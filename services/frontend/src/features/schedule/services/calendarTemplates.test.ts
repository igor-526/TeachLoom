import { http, HttpResponse, type JsonBodyType } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setApiNotifier } from "@/lib/notifications";
import { server } from "@/test/msw";
import {
  applyCalendarTemplate,
  buildScheduleReturnHref,
  buildTemplatesHref,
  createCalendarTemplate,
  deleteCalendarTemplate,
  fetchCalendarTemplates,
  formatApplyResult,
  parseTemplateWeekParam,
  renameCalendarTemplate,
  resolveSelectedTemplate,
  validateTemplateApplyForm,
  validateTemplateForm,
} from "./calendarTemplates";
import { InvalidResponseError } from "./calendarWorkspaces";


const BASE = "http://api.test";

type SeenRequest = { method: string; path: string; body?: unknown };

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

const errorNotifier = vi.fn();

beforeEach(() => {
  process.env.NEXT_PUBLIC_API_BASE_URL = BASE;
  setApiNotifier({ error: errorNotifier, warning: vi.fn() });
});

afterEach(() => {
  setApiNotifier(null);
  delete process.env.NEXT_PUBLIC_API_BASE_URL;
  vi.clearAllMocks();
});


const AUTUMN = { id: "tpl-autumn", name: "Осень" };
const QUARTER = { id: "tpl-quarter", name: "Четверть" };
const WEEKS_MESSAGE = "Число недель — от 1 до 52";

describe("calendarTemplates service", () => {
  it("окно создания: имя с обрезкой и число недель 1..52", () => {
    expect(validateTemplateForm({ name: "  Четверть ", weeksCount: 1 }, "create")).toEqual({
      ok: true,
      payload: { name: "Четверть", weeks_count: 1 },
    });
    expect(validateTemplateForm({ name: "Цикл", weeksCount: 52 }, "create")).toEqual({
      ok: true,
      payload: { name: "Цикл", weeks_count: 52 },
    });
    for (const weeksCount of [0, 53, 1.5, null]) {
      expect(validateTemplateForm({ name: "Цикл", weeksCount }, "create")).toEqual({
        ok: false,
        errors: { weeksCount: WEEKS_MESSAGE },
      });
    }
    expect(validateTemplateForm({ name: " ", weeksCount: 1 }, "create")).toEqual({
      ok: false,
      errors: { name: "Введите наименование" },
    });
    expect(validateTemplateForm({ name: "а".repeat(101), weeksCount: 1 }, "create")).toEqual({
      ok: false,
      errors: { name: "Наименование — не более 100 символов" },
    });
  });

  it("окно изменения проверяет и отправляет только наименование", () => {
    expect(validateTemplateForm({ name: "Осень 2027", weeksCount: null }, "edit")).toEqual({
      ok: true,
      payload: { name: "Осень 2027" },
    });
  });

  it("окно применения: воркспейс, понедельник, число недель и пояс браузера", () => {
    expect(
      validateTemplateApplyForm(
        { workspaceId: "ws", monday: new Date(2027, 0, 11), weeksCount: 5 },
        "Europe/Moscow",
      ),
    ).toEqual({
      ok: true,
      payload: {
        workspace_id: "ws",
        start_week: "2027-01-11",
        weeks_count: 5,
        timezone: "Europe/Moscow",
      },
    });
    expect(
      validateTemplateApplyForm(
        { workspaceId: null, monday: new Date(2027, 0, 11), weeksCount: 53 },
        "Europe/Moscow",
      ),
    ).toEqual({
      ok: false,
      errors: { workspaceId: "Выберите воркспейс", weeksCount: WEEKS_MESSAGE },
    });
  });

  it("итог, номер недели цикла и выбор шаблона", () => {
    expect(formatApplyResult({ created_events: 4, skipped_weeks: 1 })).toBe(
      "Создано занятий: 4. Пропущено занятых недель: 1.",
    );
    expect(parseTemplateWeekParam("2")).toBe(2);
    for (const raw of [null, "", "0", "-1", "1.5", "02", "abc"]) {
      expect(parseTemplateWeekParam(raw)).toBeNull();
    }
    expect(resolveSelectedTemplate([AUTUMN, QUARTER], QUARTER.id)).toBe(QUARTER);
    expect(resolveSelectedTemplate([AUTUMN, QUARTER], "deleted")).toBe(AUTUMN);
    expect(resolveSelectedTemplate([AUTUMN, QUARTER], null)).toBe(AUTUMN);
    expect(resolveSelectedTemplate([], null)).toBeNull();
  });

  it("ссылки: «Шаблоны» без основного воркспейса, возврат без отсутствующих параметров", () => {
    const monday = new Date(2027, 0, 11);
    expect(buildTemplatesHref("ws", monday)).toBe("/schedule/templates?workspace=ws&week=2027-01-11");
    expect(buildTemplatesHref(null, monday)).toBe("/schedule/templates?week=2027-01-11");
    expect(buildScheduleReturnHref("ws", "2027-01-11")).toBe(
      "/schedule?workspace=ws&week=2027-01-11",
    );
    expect(buildScheduleReturnHref(null, "2027-01-11")).toBe("/schedule?week=2027-01-11");
    expect(buildScheduleReturnHref(null, null)).toBe("/schedule");
  });

  it("пути и тела запросов шаблонов", async () => {
    const seen: SeenRequest[] = [];
    server.use(
      http.get(`${BASE}/calendar-templates`, record(seen, [AUTUMN, QUARTER])),
      http.post(`${BASE}/calendar-templates`, record(seen, AUTUMN)),
      http.post(`${BASE}/calendar-templates/:id`, record(seen, QUARTER)),
      http.delete(`${BASE}/calendar-templates/:id`, record(seen, { status: "ok" })),
      http.post(
        `${BASE}/calendar-templates/:id/apply`,
        record(seen, { created_events: 0, skipped_weeks: 5 }),
      ),
    );
    const apply = {
      workspace_id: "ws",
      start_week: "2027-01-11",
      weeks_count: 5,
      timezone: "Europe/Moscow",
    };

    await expect(fetchCalendarTemplates()).resolves.toEqual([AUTUMN, QUARTER]);
    await expect(createCalendarTemplate({ name: "Осень", weeks_count: 2 })).resolves.toEqual(AUTUMN);
    await expect(renameCalendarTemplate(QUARTER.id, { name: "Четверть" })).resolves.toEqual(QUARTER);
    await expect(deleteCalendarTemplate(QUARTER.id)).resolves.toEqual({ status: "ok" });
    await expect(applyCalendarTemplate(AUTUMN.id, apply)).resolves.toEqual({
      created_events: 0,
      skipped_weeks: 5,
    });
    expect(seen).toEqual([
      { method: "GET", path: "/calendar-templates", body: undefined },
      { method: "POST", path: "/calendar-templates", body: { name: "Осень", weeks_count: 2 } },
      { method: "POST", path: "/calendar-templates/tpl-quarter", body: { name: "Четверть" } },
      { method: "DELETE", path: "/calendar-templates/tpl-quarter", body: undefined },
      { method: "POST", path: "/calendar-templates/tpl-autumn/apply", body: apply },
    ]);
  });

  it("отклоняет неверный ответ списка и итога применения", async () => {
    server.use(
      http.get(`${BASE}/calendar-templates`, () => HttpResponse.json([{ id: 1 }])),
      http.post(`${BASE}/calendar-templates/:id/apply`, () =>
        HttpResponse.json({ created_events: -1, skipped_weeks: 0 }),
      ),
    );

    await expect(fetchCalendarTemplates()).rejects.toBeInstanceOf(InvalidResponseError);
    await expect(
      applyCalendarTemplate("tpl", {
        workspace_id: "ws",
        start_week: "2027-01-11",
        weeks_count: 1,
        timezone: "UTC",
      }),
    ).rejects.toBeInstanceOf(InvalidResponseError);
    expect(errorNotifier).toHaveBeenCalledTimes(2);
  });
});
