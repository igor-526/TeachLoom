import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { setApiNotifier } from "@/lib/notifications";
import { server } from "@/test/msw";
import {
  copyTextToClipboard,
  createProjectAccess,
  createTeacherEntry,
  listProjectAccesses,
  revokeProjectAccess,
} from "./projectAccess";
import { InvalidResponseError } from "./projects";

const BASE = "http://api.test";

const SAMPLE_ACCESS = {
  id: "11111111-1111-1111-1111-111111111111",
  project_name: "demo 1",
  name: "Группа А",
  url: "https://slides.example.com/demo%201/?token=abc",
  created_at: "2026-12-18T10:00:00Z",
  expires_at: "2026-12-19T10:00:00Z",
};

describe("projectAccess service", () => {
  const errorNotifier = vi.fn();
  const warningNotifier = vi.fn();

  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = BASE;
    setApiNotifier({ error: errorNotifier, warning: warningNotifier });
    errorNotifier.mockClear();
    warningNotifier.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    setApiNotifier(null);
    delete process.env.NEXT_PUBLIC_API_BASE_URL;
  });

  it("выполняет list/create/отзыв (DELETE) и createTeacherEntry с кодированием project_name", async () => {
    server.use(
      http.get(`${BASE}/projects/:name/accesses`, ({ params }) => {
        expect(params.name).toBe("demo 1");
        return HttpResponse.json([SAMPLE_ACCESS]);
      }),
      http.post(`${BASE}/projects/:name/accesses`, async ({ request }) => {
        expect(await request.json()).toEqual({ name: "Группа А", duration_hours: 24 });
        return HttpResponse.json(SAMPLE_ACCESS);
      }),
      http.delete(`${BASE}/project-accesses/${SAMPLE_ACCESS.id}`, () =>
        HttpResponse.json({ status: "ok" }),
      ),
      http.post(`${BASE}/projects/:name/teacher-entry`, () =>
        HttpResponse.json({ url: "https://slides.example.com/_auth/teacher?ticket=t1" }),
      ),
    );

    expect(await listProjectAccesses("demo 1")).toEqual([SAMPLE_ACCESS]);
    expect(
      await createProjectAccess("demo 1", { name: "Группа А", duration_hours: 24 }),
    ).toEqual(SAMPLE_ACCESS);
    expect(await revokeProjectAccess(SAMPLE_ACCESS.id)).toEqual({ status: "ok" });
    expect(await createTeacherEntry("demo 1")).toEqual({
      url: "https://slides.example.com/_auth/teacher?ticket=t1",
    });
  });

  it("отклоняет невалидный ответ Zod", async () => {
    server.use(
      http.get(`${BASE}/projects/demo/accesses`, () =>
        HttpResponse.json([{ id: 123 }]),
      ),
      http.post(`${BASE}/projects/demo/teacher-entry`, () =>
        HttpResponse.json({}),
      ),
    );

    await expect(listProjectAccesses("demo")).rejects.toBeInstanceOf(
      InvalidResponseError,
    );
    await expect(createTeacherEntry("demo")).rejects.toBeInstanceOf(
      InvalidResponseError,
    );
    expect(errorNotifier).toHaveBeenCalledTimes(2);
  });

  it("copyTextToClipboard использует navigator.clipboard и fallback execCommand", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    expect(await copyTextToClipboard("https://example.com")).toBe(true);
    expect(writeText).toHaveBeenCalledWith("https://example.com");

    writeText.mockRejectedValueOnce(new Error("denied"));
    const execSpy = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, "execCommand", {
      value: execSpy,
      configurable: true,
    });
    expect(await copyTextToClipboard("fallback")).toBe(true);
    expect(execSpy).toHaveBeenCalledWith("copy");
  });
});
