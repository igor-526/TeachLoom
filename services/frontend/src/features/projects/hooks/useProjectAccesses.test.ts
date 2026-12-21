import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ProjectAccessDto } from "@/types/api/projectAccess";
import * as service from "../services/projectAccess";
import { useProjectAccesses } from "./useProjectAccesses";

const ACCESS_A: ProjectAccessDto = {
  id: "a1",
  project_name: "alpha",
  name: "Ученик А",
  url: "https://slides.example.com/alpha/?token=a",
  created_at: "2026-12-18T10:00:00Z",
  expires_at: null,
};

const ACCESS_B: ProjectAccessDto = {
  id: "b1",
  project_name: "beta",
  name: "Ученик Б",
  url: "https://slides.example.com/beta/?token=b",
  created_at: "2026-12-18T11:00:00Z",
  expires_at: "2026-12-19T11:00:00Z",
};

describe("useProjectAccesses", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("игнорирует устаревший ответ при переключении projectName", async () => {
    let resolveA!: (value: ProjectAccessDto[]) => void;
    let resolveB!: (value: ProjectAccessDto[]) => void;

    vi.spyOn(service, "listProjectAccesses").mockImplementation((name) => {
      if (name === "alpha") {
        return new Promise<ProjectAccessDto[]>((r) => {
          resolveA = r;
        });
      }
      return new Promise<ProjectAccessDto[]>((r) => {
        resolveB = r;
      });
    });

    const { result, rerender } = renderHook(
      ({ name }: { name: string | null }) => useProjectAccesses(name),
      { initialProps: { name: "alpha" as string | null } },
    );

    rerender({ name: "beta" });
    act(() => resolveB([ACCESS_B]));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.accesses).toEqual([ACCESS_B]);

    act(() => resolveA([ACCESS_A]));
    expect(result.current.accesses).toEqual([ACCESS_B]);

    rerender({ name: null });
    expect(result.current.accesses).toEqual([]);
    expect(result.current.loading).toBe(false);
  });

  it("поддерживает createAccess и revokeAccess", async () => {
    vi.spyOn(service, "listProjectAccesses").mockResolvedValue([ACCESS_A]);
    const created: ProjectAccessDto = { ...ACCESS_A, id: "a2", name: "Новый" };
    vi.spyOn(service, "createProjectAccess").mockResolvedValue(created);
    vi.spyOn(service, "revokeProjectAccess").mockResolvedValue({ status: "ok" });

    const { result } = renderHook(() => useProjectAccesses("alpha"));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.createAccess({ name: "Новый", duration_hours: null });
    });
    expect(result.current.accesses.map((i) => i.id)).toEqual(["a2", "a1"]);

    await act(async () => {
      await result.current.revokeAccess("a1");
    });
    expect(service.revokeProjectAccess).toHaveBeenCalledWith("a1");
    expect(result.current.accesses.map((i) => i.id)).toEqual(["a2"]);
  });
});
