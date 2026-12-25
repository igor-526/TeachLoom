import { settings, status } from "@/test/calendarStatuses";
import { act, renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setApiNotifier } from "@/lib/notifications";
import { server } from "@/test/msw";
import { getTestUrl, setTestUrl } from "@/test/navigation";
import { getWeekRange } from "../services/scheduleWeek";
import { useCalendarWorkspaces } from "./useCalendarWorkspaces";
import { useEventEditor } from "./useEventEditor";
import { useEventInteractions } from "./useEventInteractions";
import { useScheduleParticipants } from "./useScheduleParticipants";
import { useScheduleUrlState } from "./useScheduleUrlState";
import { useWeekEvents } from "./useWeekEvents";
import { useWorkspaceEditor } from "./useWorkspaceEditor";

vi.mock("next/navigation", async () => {
  const { navigationModule } = await import("@/test/navigation");
  return navigationModule;
});

const BASE = "http://api.test";
const MAIN_ID = "0c0a1e4d-2026-4c13-8013-000000000001";
const SCHOOL_ID = "11111111-1111-4111-8111-111111111111";
const EVENT_ID = "44444444-4444-4444-8444-444444444444";
const MAIN = { id: MAIN_ID, name: "Основной", is_main: true };
const SCHOOL = { id: SCHOOL_ID, name: "Школа", is_main: false };
const EVENT = {
  id: EVENT_ID,
  workspace_id: MAIN_ID,
  status_id: null,
  comment: null,
  student_id: null,
  group_id: "33333333-3333-4333-8333-333333333333",
  starts_at: "2026-12-22T07:00:00Z",
  ends_at: "2026-12-22T08:00:00Z",
};
const WEEK_1 = getWeekRange(new Date(2026, 11, 21));
const WEEK_2 = getWeekRange(new Date(2026, 11, 28));

describe("schedule hooks", () => {
  const errorNotifier = vi.fn();
  const warningNotifier = vi.fn();

  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = BASE;
    server.use(http.get(`${BASE}/user-settings/calendar-statuses`, () => HttpResponse.json(settings)));
    setApiNotifier({ error: errorNotifier, warning: warningNotifier });
    setTestUrl("/schedule");
  });

  afterEach(() => {
    setApiNotifier(null);
    delete process.env.NEXT_PUBLIC_API_BASE_URL;
    vi.clearAllMocks();
  });

  it("useScheduleUrlState читает и пишет workspace и week в адресе", () => {
    setTestUrl("/schedule?week=2026-12-24");
    const { result } = renderHook(() => useScheduleUrlState());
    expect(result.current.workspaceId).toBeNull();
    expect(result.current.monday).toEqual(new Date(2026, 11, 21));

    act(() => {
      result.current.setWeek(new Date(2026, 11, 28));
    });
    expect(getTestUrl()).toBe("/schedule?week=2026-12-28");

    act(() => {
      result.current.setWorkspace(SCHOOL_ID);
    });
    expect(getTestUrl()).toBe(`/schedule?week=2026-12-28&workspace=${SCHOOL_ID}`);
    expect(result.current.workspaceId).toBe(SCHOOL_ID);

    act(() => {
      result.current.setWorkspace(null);
    });
    expect(getTestUrl()).toBe("/schedule?week=2026-12-28");
  });

  it("useCalendarWorkspaces: основной по умолчанию, неизвестный UUID → основной", async () => {
    server.use(http.get(`${BASE}/calendar-workspaces`, () => HttpResponse.json([MAIN, SCHOOL])));

    const byDefault = renderHook(() => useCalendarWorkspaces(null));
    expect(byDefault.result.current.selected).toBeNull();
    await waitFor(() => expect(byDefault.result.current.loading).toBe(false));
    expect(byDefault.result.current.workspaces).toEqual([MAIN, SCHOOL]);
    expect(byDefault.result.current.selected).toEqual(MAIN);

    const unknown = renderHook(() => useCalendarWorkspaces("unknown-id"));
    await waitFor(() => expect(unknown.result.current.loading).toBe(false));
    expect(unknown.result.current.selected).toEqual(MAIN);

    const known = renderHook(() => useCalendarWorkspaces(SCHOOL_ID));
    await waitFor(() => expect(known.result.current.selected).toEqual(SCHOOL));
  });

  it("useCalendarWorkspaces ждёт новый воркспейс в перезапрошенном списке", async () => {
    let list = [MAIN];
    server.use(http.get(`${BASE}/calendar-workspaces`, () => HttpResponse.json(list)));
    const { result, rerender } = renderHook(({ id }) => useCalendarWorkspaces(id), {
      initialProps: { id: null as string | null },
    });
    await waitFor(() => expect(result.current.selected).toEqual(MAIN));

    list = [MAIN, SCHOOL];
    rerender({ id: SCHOOL_ID });
    act(() => {
      result.current.reload();
    });
    expect(result.current.selected).toBeNull();
    await waitFor(() => expect(result.current.selected).toEqual(SCHOOL));
  });

  it("useCalendarWorkspaces показывает ошибку загрузки и повторяет запрос", async () => {
    let fail = true;
    server.use(
      http.get(`${BASE}/calendar-workspaces`, () =>
        fail
          ? HttpResponse.json({ detail: "Ошибка сервера" }, { status: 500 })
          : HttpResponse.json([MAIN]),
      ),
    );
    const { result } = renderHook(() => useCalendarWorkspaces(null));
    await waitFor(() => expect(result.current.error).toBe("Ошибка сервера"));

    fail = false;
    act(() => {
      result.current.reload();
    });
    await waitFor(() => expect(result.current.selected).toEqual(MAIN));
    expect(result.current.error).toBeNull();
  });

  it("useWeekEvents перезапрашивает неделю при смене воркспейса и недели", async () => {
    const seen: Array<{ workspace: string; from: string }> = [];
    server.use(
      http.get(`${BASE}/calendar-workspaces/:id/events`, ({ request, params }) => {
        seen.push({
          workspace: String(params.id),
          from: new URL(request.url).searchParams.get("from") ?? "",
        });
        return HttpResponse.json([EVENT]);
      }),
    );
    const { result, rerender } = renderHook(
      ({ workspace, week }) => useWeekEvents(workspace, week),
      { initialProps: { workspace: null as string | null, week: WEEK_1 } },
    );
    expect(result.current.loading).toBe(true);
    expect(seen).toHaveLength(0);

    rerender({ workspace: MAIN_ID, week: WEEK_1 });
    await waitFor(() => expect(result.current.events).toEqual([EVENT]));

    rerender({ workspace: SCHOOL_ID, week: WEEK_1 });
    expect(result.current.events).toEqual([]);
    await waitFor(() => expect(result.current.loading).toBe(false));

    rerender({ workspace: SCHOOL_ID, week: WEEK_2 });
    await waitFor(() => expect(seen).toHaveLength(3));
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => {
      result.current.reload();
    });
    expect(result.current.events).toEqual([EVENT]);
    await waitFor(() => expect(seen).toHaveLength(4));

    expect(seen.map((item) => item.workspace)).toEqual([MAIN_ID, SCHOOL_ID, SCHOOL_ID, SCHOOL_ID]);
    expect(new Date(seen[1].from).getTime()).toBe(WEEK_1.start.getTime());
    expect(new Date(seen[2].from).getTime()).toBe(WEEK_2.start.getTime());
  });

  it("при неизвестном статусе повторяет оба чтения только один раз", async () => {
    let weeks = 0;
    let lists = 0;
    server.use(
      http.get(`${BASE}/user-settings/calendar-statuses`, () => {
        lists++;
        return HttpResponse.json(settings);
      }),
      http.get(`${BASE}/calendar-workspaces/:id/events`, () => {
        weeks++;
        return HttpResponse.json([{ ...EVENT, status_id: status.id }]);
      }),
    );
    const { result } = renderHook(() => useWeekEvents(MAIN_ID, WEEK_1));
    await waitFor(() => expect(result.current.error).toMatch(/Справочник статусов/));
    expect([weeks, lists]).toEqual([2, 2]);
  });

  it("блокирует повтор назначения и игнорирует позднюю карточку предыдущей недели", async () => {
    let writes = 0;
    const response = Promise.withResolvers<Response>();
    server.use(
      http.get(`${BASE}/user-settings/calendar-statuses`, () => HttpResponse.json({ ...settings, statuses: [status] })),
      http.get(`${BASE}/calendar-workspaces/:id/events`, () => HttpResponse.json([EVENT])),
      http.post(`${BASE}/calendar-events/:id/status`, () => {
        writes++;
        return response.promise;
      }),
    );
    const { result, rerender } = renderHook((week) => useWeekEvents(MAIN_ID, week), { initialProps: WEEK_1 });
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => {
      void result.current.changeStatus(EVENT_ID, status.id);
      void result.current.changeStatus(EVENT_ID, status.id);
    });
    rerender(WEEK_2);
    await waitFor(() => expect(result.current.loading).toBe(false));
    response.resolve(HttpResponse.json({ ...EVENT, status_id: status.id }));
    await waitFor(() => expect(result.current.savingStatus).toBe(false));
    expect(writes).toBe(1);
    expect(result.current.events[0].status_id).toBeNull();
  });

  it("отклонённое назначение перечитывает неделю и настройки", async () => {
    let weeks = 0;
    let lists = 0;
    server.use(
      http.get(`${BASE}/user-settings/calendar-statuses`, () => {
        lists++;
        return HttpResponse.json({ ...settings, statuses: [status] });
      }),
      http.get(`${BASE}/calendar-workspaces/:id/events`, () => {
        weeks++;
        return HttpResponse.json([EVENT]);
      }),
      http.post(`${BASE}/calendar-events/:id/status`, () =>
        HttpResponse.json({ detail: "Статус удалён" }, { status: 400 })),
    );
    const { result } = renderHook(() => useWeekEvents(MAIN_ID, WEEK_1));
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => result.current.changeStatus(EVENT_ID, status.id));
    await waitFor(() => expect([weeks, lists]).toEqual([2, 2]));
    expect(errorNotifier).toHaveBeenCalledWith("Статус удалён");
    expect(result.current.events[0].status_id).toBeNull();
  });

  it("useWeekEvents показывает ошибку загрузки занятий", async () => {
    server.use(
      http.get(`${BASE}/calendar-workspaces/:id/events`, () =>
        HttpResponse.json({ detail: "Ошибка сервера" }, { status: 500 }),
      ),
    );
    const { result } = renderHook(() => useWeekEvents(MAIN_ID, WEEK_1));
    await waitFor(() => expect(result.current.error).toBe("Ошибка сервера"));
    expect(errorNotifier).toHaveBeenCalledWith("Ошибка сервера");
  });

  it("useEventInteractions: ошибка переноса → revert() и перезапрос недели", async () => {
    server.use(
      http.post(`${BASE}/calendar-events/:id/time`, () =>
        HttpResponse.json({ detail: "Занятие не найдено" }, { status: 404 }),
      ),
    );
    const reload = vi.fn();
    const revert = vi.fn();
    const { result } = renderHook(() => useEventInteractions(reload));

    await act(async () => {
      await result.current.changeTime({
        eventId: EVENT_ID,
        start: new Date(2026, 11, 24, 12),
        end: new Date(2026, 11, 24, 13),
        revert,
      });
    });
    expect(revert).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(warningNotifier).toHaveBeenCalledWith("Занятие не найдено");
  });

  it("useEventInteractions: успешный перенос отправляет время и перезапрашивает неделю", async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post(`${BASE}/calendar-events/:id/time`, async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json(EVENT);
      }),
    );
    const reload = vi.fn();
    const revert = vi.fn();
    const { result } = renderHook(() => useEventInteractions(reload));
    const start = new Date(2026, 11, 24, 12);
    const end = new Date(2026, 11, 24, 13);

    await act(async () => {
      await result.current.changeTime({ eventId: EVENT_ID, start, end, revert });
    });
    expect(revert).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalledTimes(1);
    const [body] = bodies as Array<{ starts_at: string; ends_at: string }>;
    expect(new Date(body.starts_at).getTime()).toBe(start.getTime());
    expect(new Date(body.ends_at).getTime()).toBe(end.getTime());
  });

  it("useEventInteractions: 404 удаления → перезапрос, 500 — без перезапроса", async () => {
    let status = 404;
    server.use(
      http.delete(`${BASE}/calendar-events/:id`, () =>
        HttpResponse.json({ detail: "Занятие не найдено" }, { status }),
      ),
    );
    const reload = vi.fn();
    const { result } = renderHook(() => useEventInteractions(reload));

    await act(async () => {
      await result.current.removeEvent(EVENT_ID);
    });
    expect(reload).toHaveBeenCalledTimes(1);
    expect(warningNotifier).toHaveBeenCalledWith("Занятие не найдено");

    status = 500;
    await act(async () => {
      await result.current.removeEvent(EVENT_ID);
    });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("useScheduleParticipants загружает учеников и группы", async () => {
    server.use(
      http.get(`${BASE}/students`, () => HttpResponse.json([])),
      http.get(`${BASE}/student-groups`, () =>
        HttpResponse.json([{ id: "g", name: "Группа", comment: "" }]),
      ),
    );
    const { result } = renderHook(() => useScheduleParticipants());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.participants.groups).toHaveLength(1);
    expect(result.current.error).toBeNull();
  });

  it("useWorkspaceEditor создаёт или переименовывает по режиму окна", async () => {
    const seen: string[] = [];
    server.use(
      http.post(`${BASE}/calendar-workspaces`, () => {
        seen.push("create");
        return HttpResponse.json(SCHOOL);
      }),
      http.post(`${BASE}/calendar-workspaces/:id`, ({ params }) => {
        seen.push(`rename:${String(params.id)}`);
        return HttpResponse.json(SCHOOL);
      }),
    );
    const { result } = renderHook(() => useWorkspaceEditor());

    act(() => {
      result.current.openCreate();
    });
    expect(result.current.modal).toEqual({ mode: "create" });
    await act(async () => {
      await result.current.save({ name: "Школа" });
    });

    act(() => {
      result.current.openEdit(SCHOOL);
    });
    await act(async () => {
      await result.current.save({ name: "Школа" });
    });
    act(() => {
      result.current.close();
    });
    expect(result.current.modal).toBeNull();
    expect(seen).toEqual(["create", `rename:${SCHOOL_ID}`]);
  });

  it("useEventEditor хранит дату колонки и создаёт занятие в воркспейсе", async () => {
    const paths: string[] = [];
    server.use(
      http.post(`${BASE}/calendar-workspaces/:id/events`, ({ request }) => {
        paths.push(new URL(request.url).pathname);
        return HttpResponse.json(EVENT);
      }),
    );
    const { result } = renderHook(() => {
      const [workspace] = useState<string | null>(MAIN_ID);
      return useEventEditor(workspace, () => {});
    });
    const date = new Date(2026, 11, 23);

    act(() => {
      result.current.open(date);
    });
    expect(result.current.editor).toEqual({ mode: "create", date });
    await act(async () => {
      await result.current.save(
        { status_id: null, comment: null },
        { kind: "group", participantId: EVENT.group_id, start: "10:00", end: "11:00" },
      );
    });
    expect(paths).toEqual([`/calendar-workspaces/${MAIN_ID}/events`]);
    act(() => {
      result.current.close();
    });
    expect(result.current.editor).toBeNull();
  });
});
