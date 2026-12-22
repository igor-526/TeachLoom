import { http, HttpResponse, type JsonBodyType } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setApiNotifier } from "@/lib/notifications";
import { server } from "@/test/msw";
import {
  TEMPLATE_REFERENCE_MONDAY,
  buildTemplateEventCreatePayload,
  buildTemplateEventTimePayload,
  buildTemplateWeekCalendarEvents,
  changeTemplateEventTime,
  createTemplateEvent,
  datesToTemplateTime,
  deleteTemplateEvent,
  fetchTemplateWeekEvents,
  formatTemplateWeekday,
  templateTimeToDates,
} from "./calendarTemplateEvents";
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


const EVENT = {
  id: "e1",
  week_id: "w1",
  student_id: null,
  group_id: "g1",
  weekday: 3,
  start_minute: 720,
  end_minute: 780,
};

function reference(dayOffset: number, hours: number, minutes = 0): Date {
  return new Date(2001, 0, 1 + dayOffset, hours, minutes);
}

describe("calendarTemplateEvents service", () => {
  it("опорная неделя — понедельник 01.01.2001", () => {
    expect(TEMPLATE_REFERENCE_MONDAY.getDay()).toBe(1);
    expect(TEMPLATE_REFERENCE_MONDAY.getTime()).toBe(new Date(2001, 0, 1).getTime());
  });

  it("день и минуты ↔ моменты опорной недели, окончание в полночь — 1440", () => {
    expect(templateTimeToDates({ weekday: 3, start_minute: 720, end_minute: 780 })).toEqual({
      start: reference(2, 12),
      end: reference(2, 13),
    });
    expect(templateTimeToDates({ weekday: 7, start_minute: 1380, end_minute: 1440 })).toEqual({
      start: reference(6, 23),
      end: reference(7, 0),
    });
    expect(datesToTemplateTime(reference(6, 23), reference(7, 0))).toEqual({
      weekday: 7,
      start_minute: 1380,
      end_minute: 1440,
    });
    expect(datesToTemplateTime(reference(4, 10), reference(4, 11, 30))).toEqual({
      weekday: 5,
      start_minute: 600,
      end_minute: 690,
    });
    expect(datesToTemplateTime(reference(0, 23), reference(1, 1))).toBeNull();
    expect(datesToTemplateTime(reference(7, 10), reference(7, 11))).toBeNull();
    expect(datesToTemplateTime(reference(-1, 10), reference(-1, 11))).toBeNull();
    expect(buildTemplateEventTimePayload(null, reference(0, 11))).toBeNull();
  });

  it("тело создания — день недели и минуты без дат", () => {
    const payload = buildTemplateEventCreatePayload(
      { kind: "student", participantId: "s1", start: "10:00", end: "11:00" },
      reference(1, 0),
    );
    expect(payload).toEqual({
      student_id: "s1",
      group_id: null,
      weekday: 2,
      start_minute: 600,
      end_minute: 660,
    });
    expect(
      buildTemplateEventCreatePayload(
        { kind: "group", participantId: "g1", start: "23:00", end: "23:55" },
        reference(6, 0),
      ),
    ).toEqual({ student_id: null, group_id: "g1", weekday: 7, start_minute: 1380, end_minute: 1435 });
    expect(() =>
      buildTemplateEventCreatePayload(
        { kind: "group", participantId: "g1", start: "10:00", end: "11:00" },
        new Date(2027, 0, 11),
      ),
    ).toThrow();
  });

  it("подписи дня и занятия для календаря", () => {
    expect(Array.from({ length: 7 }, (_, index) => formatTemplateWeekday(reference(index, 0)))).toEqual([
      "Понедельник",
      "Вторник",
      "Среда",
      "Четверг",
      "Пятница",
      "Суббота",
      "Воскресенье",
    ]);
    expect(
      buildTemplateWeekCalendarEvents([EVENT], {
        students: [],
        groups: [{ id: "g1", name: "Английский A1", comment: "" }],
      }),
    ).toEqual([{ id: "e1", title: "Английский A1", start: reference(2, 12), end: reference(2, 13) }]);
    expect(buildTemplateWeekCalendarEvents([EVENT], { students: [], groups: [] })[0].title).toBe(
      "Группа удалена",
    );
  });

  it("пути и тела запросов занятий шаблона", async () => {
    const seen: SeenRequest[] = [];
    server.use(
      http.get(`${BASE}/calendar-template-weeks/:id/events`, record(seen, [EVENT])),
      http.post(`${BASE}/calendar-template-weeks/:id/events`, record(seen, EVENT)),
      http.post(`${BASE}/calendar-template-events/:id/time`, record(seen, EVENT)),
      http.delete(`${BASE}/calendar-template-events/:id`, record(seen, { status: "ok" })),
    );
    const create = { student_id: null, group_id: "g1", weekday: 3, start_minute: 720, end_minute: 780 };
    const time = { weekday: 5, start_minute: 720, end_minute: 1440 };

    await expect(fetchTemplateWeekEvents("w1")).resolves.toEqual([EVENT]);
    await expect(createTemplateEvent("w1", create)).resolves.toEqual(EVENT);
    await expect(changeTemplateEventTime("e1", time)).resolves.toEqual(EVENT);
    await expect(deleteTemplateEvent("e1")).resolves.toEqual({ status: "ok" });
    expect(seen).toEqual([
      { method: "GET", path: "/calendar-template-weeks/w1/events", body: undefined },
      { method: "POST", path: "/calendar-template-weeks/w1/events", body: create },
      { method: "POST", path: "/calendar-template-events/e1/time", body: time },
      { method: "DELETE", path: "/calendar-template-events/e1", body: undefined },
    ]);
  });

  it("отклоняет день вне 1..7 и минуты вне суток", async () => {
    server.use(
      http.get(`${BASE}/calendar-template-weeks/w8/events`, () =>
        HttpResponse.json([{ ...EVENT, weekday: 8 }]),
      ),
      http.get(`${BASE}/calendar-template-weeks/w9/events`, () =>
        HttpResponse.json([{ ...EVENT, end_minute: 1441 }]),
      ),
    );
    await expect(fetchTemplateWeekEvents("w8")).rejects.toBeInstanceOf(InvalidResponseError);
    await expect(fetchTemplateWeekEvents("w9")).rejects.toBeInstanceOf(InvalidResponseError);
    expect(errorNotifier).toHaveBeenCalledTimes(2);
  });
});
