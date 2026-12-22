import { http, HttpResponse, type JsonBodyType } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "@/api";
import { setApiNotifier } from "@/lib/notifications";
import { server } from "@/test/msw";
import {
  INVALID_RESPONSE_MESSAGE,
  InvalidResponseError,
  createCalendarWorkspace,
  deleteCalendarWorkspace,
  fetchCalendarWorkspaces,
  renameCalendarWorkspace,
  resolveSelectedWorkspace,
  validateWorkspaceForm,
} from "./calendarWorkspaces";

const BASE = "http://api.test";
const MAIN_ID = "0c0a1e4d-2026-4c13-8013-000000000001";
const SCHOOL_ID = "11111111-1111-4111-8111-111111111111";
const MAIN = { id: MAIN_ID, name: "Основной", is_main: true };
const SCHOOL = { id: SCHOOL_ID, name: "Школа", is_main: false };

type SeenRequest = { method: string; path: string; body?: unknown };

describe("calendarWorkspaces service", () => {
  const errorNotifier = vi.fn();
  const warningNotifier = vi.fn();

  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = BASE;
    setApiNotifier({ error: errorNotifier, warning: warningNotifier });
  });

  afterEach(() => {
    setApiNotifier(null);
    delete process.env.NEXT_PUBLIC_API_BASE_URL;
    vi.clearAllMocks();
  });

  function record(seen: SeenRequest[], response: JsonBodyType) {
    return async ({ request }: { request: Request }) => {
      const url = new URL(request.url);
      const text = await request.text();
      seen.push({
        method: request.method,
        path: url.pathname,
        body: text ? (JSON.parse(text) as unknown) : undefined,
      });
      return HttpResponse.json(response);
    };
  }

  it("загружает список в порядке ответа", async () => {
    const seen: SeenRequest[] = [];
    server.use(http.get(`${BASE}/calendar-workspaces`, record(seen, [MAIN, SCHOOL])));

    await expect(fetchCalendarWorkspaces()).resolves.toEqual([MAIN, SCHOOL]);
    expect(seen).toEqual([{ method: "GET", path: "/calendar-workspaces", body: undefined }]);
  });

  it("создаёт, переименовывает и удаляет по UUID через POST/DELETE", async () => {
    const seen: SeenRequest[] = [];
    server.use(
      http.post(`${BASE}/calendar-workspaces`, record(seen, SCHOOL)),
      http.post(`${BASE}/calendar-workspaces/:id`, record(seen, { ...SCHOOL, name: "ШКОЛА" })),
      http.delete(`${BASE}/calendar-workspaces/:id`, record(seen, { status: "ok" })),
    );

    await expect(createCalendarWorkspace({ name: "Школа" })).resolves.toEqual(SCHOOL);
    await expect(renameCalendarWorkspace(SCHOOL_ID, { name: "ШКОЛА" })).resolves.toEqual({
      ...SCHOOL,
      name: "ШКОЛА",
    });
    await expect(deleteCalendarWorkspace(SCHOOL_ID)).resolves.toEqual({ status: "ok" });
    expect(seen).toEqual([
      { method: "POST", path: "/calendar-workspaces", body: { name: "Школа" } },
      { method: "POST", path: `/calendar-workspaces/${SCHOOL_ID}`, body: { name: "ШКОЛА" } },
      { method: "DELETE", path: `/calendar-workspaces/${SCHOOL_ID}`, body: undefined },
    ]);
  });

  it.each([
    ["список", () => fetchCalendarWorkspaces(), "get", "/calendar-workspaces", [{ id: MAIN_ID, name: "Основной" }]],
    ["создание", () => createCalendarWorkspace({ name: "Школа" }), "post", "/calendar-workspaces", { id: SCHOOL_ID, name: 1, is_main: false }],
    ["переименование", () => renameCalendarWorkspace(SCHOOL_ID, { name: "Школа" }), "post", `/calendar-workspaces/${SCHOOL_ID}`, { id: SCHOOL_ID }],
    ["удаление", () => deleteCalendarWorkspace(SCHOOL_ID), "delete", `/calendar-workspaces/${SCHOOL_ID}`, { status: "deleted" }],
  ] as const)("отклоняет неверный ответ (%s) через Zod", async (_name, call, method, path, body) => {
    server.use(http[method](`${BASE}${path}`, () => HttpResponse.json(body)));

    const error = await call().catch((err: unknown) => err);
    expect(error).toBeInstanceOf(InvalidResponseError);
    expect(errorNotifier).toHaveBeenCalledWith(INVALID_RESPONSE_MESSAGE);
  });

  it("пробрасывает 400 с detail", async () => {
    server.use(
      http.post(`${BASE}/calendar-workspaces`, () =>
        HttpResponse.json(
          { detail: "Воркспейс с таким наименованием уже есть" },
          { status: 400 },
        ),
      ),
    );

    const error = await createCalendarWorkspace({ name: "школа" }).catch((err: unknown) => err);
    expect(error).toBeInstanceOf(ApiClientError);
    expect((error as ApiClientError).detail).toBe("Воркспейс с таким наименованием уже есть");
  });

  it("проверяет наименование: обязательно, до 100 символов, с обрезкой", () => {
    expect(validateWorkspaceForm({ name: "  Школа " })).toEqual({
      ok: true,
      values: { name: "Школа" },
    });
    expect(validateWorkspaceForm({ name: "   " })).toEqual({
      ok: false,
      errors: { name: "Введите наименование" },
    });
    expect(validateWorkspaceForm({ name: "я".repeat(100) }).ok).toBe(true);
    expect(validateWorkspaceForm({ name: "я".repeat(101) })).toEqual({
      ok: false,
      errors: { name: "Наименование — не более 100 символов" },
    });
  });

  it("выбирает воркспейс из адреса, а неизвестный или пустой — основной", () => {
    const list = [MAIN, SCHOOL];
    expect(resolveSelectedWorkspace(list, SCHOOL_ID)).toBe(SCHOOL);
    expect(resolveSelectedWorkspace(list, null)).toBe(MAIN);
    expect(resolveSelectedWorkspace(list, "unknown")).toBe(MAIN);
    expect(resolveSelectedWorkspace([], null)).toBeNull();
  });
});
