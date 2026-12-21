import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  AccessSessionsPeriod,
  ProjectAccessSessionsDto,
} from "@/types/api/accessSession";
import * as service from "../services/accessSessions";
import { useAccessSessions } from "./useAccessSessions";

const PERIOD_A: AccessSessionsPeriod = {
  from: new Date("2026-12-15T00:00:00Z"),
  to: new Date("2026-12-22T00:00:00Z"),
};

const PERIOD_B: AccessSessionsPeriod = {
  from: new Date("2026-12-01T00:00:00Z"),
  to: new Date("2026-12-08T00:00:00Z"),
};

function row(accessId: string): ProjectAccessSessionsDto {
  return {
    access_id: accessId,
    access_name: accessId,
    access_created_at: "2026-12-01T00:00:00Z",
    sessions: [],
  };
}

describe("useAccessSessions", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("перезагружает данные при смене периода и игнорирует устаревший ответ", async () => {
    const resolvers = new Map<string, (rows: ProjectAccessSessionsDto[]) => void>();
    const spy = vi
      .spyOn(service, "listAccessSessions")
      .mockImplementation((_name, from) =>
        new Promise<ProjectAccessSessionsDto[]>((resolve) => {
          resolvers.set(from.toISOString(), resolve);
        }),
      );

    const { result, rerender } = renderHook(
      ({ period }: { period: AccessSessionsPeriod }) =>
        useAccessSessions("alpha", period),
      { initialProps: { period: PERIOD_A } },
    );
    expect(result.current.loading).toBe(true);
    expect(spy).toHaveBeenLastCalledWith(
      "alpha",
      PERIOD_A.from,
      PERIOD_A.to,
      expect.any(AbortSignal),
    );

    rerender({ period: PERIOD_B });
    expect(spy).toHaveBeenLastCalledWith(
      "alpha",
      PERIOD_B.from,
      PERIOD_B.to,
      expect.any(AbortSignal),
    );

    act(() => resolvers.get(PERIOD_B.from.toISOString())?.([row("b")]));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.rows).toEqual([row("b")]);

    act(() => resolvers.get(PERIOD_A.from.toISOString())?.([row("a")]));
    expect(result.current.rows).toEqual([row("b")]);
  });

  it("показывает ошибку и повторяет запрос через reload", async () => {
    const spy = vi
      .spyOn(service, "listAccessSessions")
      .mockRejectedValueOnce(new Error("сбой"))
      .mockResolvedValueOnce([row("a")]);

    const { result } = renderHook(() => useAccessSessions("alpha", PERIOD_A));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).not.toBeNull();
    expect(result.current.rows).toEqual([]);

    act(() => result.current.reload());
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBeNull();
    expect(result.current.rows).toEqual([row("a")]);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("без проекта не делает запросов", () => {
    const spy = vi.spyOn(service, "listAccessSessions");
    const { result } = renderHook(() => useAccessSessions(null, PERIOD_A));
    expect(result.current).toMatchObject({ rows: [], loading: false, error: null });
    expect(spy).not.toHaveBeenCalled();
  });
});
