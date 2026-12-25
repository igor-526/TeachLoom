import { http, HttpResponse, type JsonBodyType } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setApiNotifier } from "@/lib/notifications";
import { server } from "@/test/msw";
import {
  buildEventTimePayload,
  changeCalendarEventTime,
  createCalendarEvent,
  deleteCalendarEvent,
  fetchWeekEvents,
  toOffsetIsoString,
  validateCalendarEventForm,
} from "./calendarEvents";
import { INVALID_RESPONSE_MESSAGE, InvalidResponseError } from "./calendarWorkspaces";
import { getWeekRange } from "./scheduleWeek";

const BASE = "http://api.test";
const WORKSPACE_ID = "0c0a1e4d-2026-4c13-8013-000000000001";
const EVENT_ID = "44444444-4444-4444-8444-444444444444";
const STUDENT_ID = "11111111-1111-4111-8111-111111111111";
const GROUP_ID = "33333333-3333-4333-8333-333333333333";
const EVENT = {
  id: EVENT_ID,
  workspace_id: WORKSPACE_ID,
  status_id: null,
  comment: null,
  student_id: STUDENT_ID,
  group_id: null,
  starts_at: "2026-12-22T07:00:00Z",
  ends_at: "2026-12-22T08:00:00Z",
};
const COLUMN_DATE = new Date(2026, 11, 23);

type SeenRequest = { method: string; path: string; query: Record<string, string>; body?: unknown };

function sameMoment(iso: string, expected: Date): boolean {
  return new Date(iso).getTime() === expected.getTime();
}

describe("calendarEvents service", () => {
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

  function record(seen: SeenRequest[], response: JsonBodyType) {
    return async ({ request }: { request: Request }) => {
      const url = new URL(request.url);
      const text = await request.text();
      seen.push({
        method: request.method,
        path: url.pathname,
        query: Object.fromEntries(url.searchParams),
        body: text ? (JSON.parse(text) as unknown) : undefined,
      });
      return HttpResponse.json(response);
    };
  }

  it("toOffsetIsoString пишет локальное время с поясом браузера", () => {
    const date = new Date(2026, 11, 23, 10, 5);
    const iso = toOffsetIsoString(date);
    expect(iso).toMatch(/^2026-12-23T10:05:00[+-]\d{2}:\d{2}$/);
    expect(new Date(iso).getTime()).toBe(date.getTime());
  });

  it("запрашивает занятия недели с from/to — полуночами понедельников", async () => {
    const seen: SeenRequest[] = [];
    server.use(
      http.get(`${BASE}/calendar-workspaces/:id/events`, record(seen, [EVENT])),
    );
    const week = getWeekRange(new Date(2026, 11, 21));

    await expect(fetchWeekEvents(WORKSPACE_ID, week)).resolves.toEqual([EVENT]);
    expect(seen).toHaveLength(1);
    expect(seen[0].method).toBe("GET");
    expect(seen[0].path).toBe(`/calendar-workspaces/${WORKSPACE_ID}/events`);
    expect(sameMoment(seen[0].query.from, new Date(2026, 11, 21))).toBe(true);
    expect(sameMoment(seen[0].query.to, new Date(2026, 11, 28))).toBe(true);
    expect(seen[0].query.from).toMatch(/^2026-12-21T00:00:00[+-]\d{2}:\d{2}$/);
  });

  it("создаёт, переносит и удаляет занятие по своим путям", async () => {
    const seen: SeenRequest[] = [];
    const moved = { ...EVENT, starts_at: "2026-12-24T09:00:00Z", ends_at: "2026-12-24T10:00:00Z" };
    server.use(
      http.post(`${BASE}/calendar-workspaces/:id/events`, record(seen, EVENT)),
      http.post(`${BASE}/calendar-events/:id/time`, record(seen, moved)),
      http.delete(`${BASE}/calendar-events/:id`, record(seen, { status: "ok" })),
    );
    const create = {
      student_id: STUDENT_ID,
      group_id: null,
      starts_at: "2026-12-22T10:00:00+03:00",
      ends_at: "2026-12-22T11:00:00+03:00",
    };
    const time = { starts_at: "2026-12-24T12:00:00+03:00", ends_at: "2026-12-24T13:00:00+03:00" };

    await expect(createCalendarEvent(WORKSPACE_ID, create)).resolves.toEqual(EVENT);
    await expect(changeCalendarEventTime(EVENT_ID, time)).resolves.toEqual(moved);
    await expect(deleteCalendarEvent(EVENT_ID)).resolves.toEqual({ status: "ok" });
    expect(seen.map(({ method, path, body }) => ({ method, path, body }))).toEqual([
      { method: "POST", path: `/calendar-workspaces/${WORKSPACE_ID}/events`, body: create },
      { method: "POST", path: `/calendar-events/${EVENT_ID}/time`, body: time },
      { method: "DELETE", path: `/calendar-events/${EVENT_ID}`, body: undefined },
    ]);
  });

  const week = getWeekRange(new Date(2026, 11, 21));
  const create = { student_id: STUDENT_ID, group_id: null, starts_at: "x", ends_at: "y" };
  it.each([
    ["список: наивное время", () => fetchWeekEvents(WORKSPACE_ID, week), "get", `/calendar-workspaces/${WORKSPACE_ID}/events`, [{ ...EVENT, starts_at: "2026-12-22T10:00:00" }]],
    ["список: нет поля", () => fetchWeekEvents(WORKSPACE_ID, week), "get", `/calendar-workspaces/${WORKSPACE_ID}/events`, [{ ...EVENT, workspace_id: undefined }]],
    ["создание", () => createCalendarEvent(WORKSPACE_ID, create), "post", `/calendar-workspaces/${WORKSPACE_ID}/events`, { ...EVENT, student_id: 1 }],
    ["перенос", () => changeCalendarEventTime(EVENT_ID, { starts_at: "x", ends_at: "y" }), "post", `/calendar-events/${EVENT_ID}/time`, { id: EVENT_ID }],
    ["удаление", () => deleteCalendarEvent(EVENT_ID), "delete", `/calendar-events/${EVENT_ID}`, {}],
  ] as const)("отклоняет неверный ответ (%s) через Zod", async (_name, call, method, path, body) => {
    server.use(http[method](`${BASE}${path}`, () => HttpResponse.json(body)));

    const error = await call().catch((err: unknown) => err);
    expect(error).toBeInstanceOf(InvalidResponseError);
    expect(errorNotifier).toHaveBeenCalledWith(INVALID_RESPONSE_MESSAGE);
  });

  it("тело изменения времени строится из start/end события календаря", () => {
    const start = new Date(2026, 11, 24, 12, 0);
    const end = new Date(2026, 11, 24, 13, 0);
    const payload = buildEventTimePayload(start, end);
    expect(payload).not.toBeNull();
    expect(sameMoment(payload!.starts_at, start)).toBe(true);
    expect(sameMoment(payload!.ends_at, end)).toBe(true);
    expect(buildEventTimePayload(start, null)).toBeNull();
    expect(buildEventTimePayload(null, end)).toBeNull();
  });

  it("форма: участник обязателен, время обязательно, окончание позже начала", () => {
    expect(
      validateCalendarEventForm(
        { kind: "student", participantId: null, start: "", end: "" },
        COLUMN_DATE,
      ),
    ).toEqual({
      ok: false,
      errors: {
        participantId: "Выберите ученика или группу",
        start: "Укажите начало",
        end: "Укажите окончание",
      },
    });
    for (const end of ["10:00", "09:55"]) {
      expect(
        validateCalendarEventForm(
          { kind: "group", participantId: GROUP_ID, start: "10:00", end },
          COLUMN_DATE,
        ),
      ).toEqual({ ok: false, errors: { end: "Окончание должно быть позже начала" } });
    }
  });

  it("форма: время — в день колонки, заполнено только поле выбранного типа", () => {
    const student = validateCalendarEventForm(
      { kind: "student", participantId: STUDENT_ID, start: "10:00", end: "11:00" },
      COLUMN_DATE,
    );
    expect(student.ok).toBe(true);
    if (!student.ok) return;
    expect(student.payload.student_id).toBe(STUDENT_ID);
    expect(student.payload.group_id).toBeNull();
    expect(sameMoment(student.payload.starts_at, new Date(2026, 11, 23, 10, 0))).toBe(true);
    expect(sameMoment(student.payload.ends_at, new Date(2026, 11, 23, 11, 0))).toBe(true);

    const group = validateCalendarEventForm(
      { kind: "group", participantId: GROUP_ID, start: "19:00", end: "20:15" },
      COLUMN_DATE,
    );
    expect(group.ok && group.payload.student_id === null && group.payload.group_id).toBe(GROUP_ID);
  });
});
