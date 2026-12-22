import { act, renderHook } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setApiNotifier } from "@/lib/notifications";
import { server } from "@/test/msw";
import { getTestUrl, setTestUrl } from "@/test/navigation";
import { useScheduleTemplatesUrlState } from "./useScheduleTemplatesUrlState";
import { useTemplateWeekActions } from "./useTemplateWeekActions";

vi.mock("next/navigation", async () => {
  const { navigationModule } = await import("@/test/navigation");
  return navigationModule;
});

const BASE = "http://api.test";
const W1 = { id: "w1", template_id: "tpl", position: 1 };
const W2 = { id: "w2", template_id: "tpl", position: 2 };
const W3 = { id: "w3", template_id: "tpl", position: 3 };

describe("schedule templates hooks", () => {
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

  it("useScheduleTemplatesUrlState: шаблон и неделя цикла в адресе, возврат с исходными workspace и week", () => {
    setTestUrl("/schedule/templates?workspace=ws&week=2027-01-13&template=tpl&templateWeek=2");
    const { result } = renderHook(() => useScheduleTemplatesUrlState());
    expect(result.current).toMatchObject({
      workspaceId: "ws",
      weekParam: "2027-01-13",
      monday: new Date(2027, 0, 11),
      templateId: "tpl",
      templateWeek: 2,
      returnHref: "/schedule?workspace=ws&week=2027-01-13",
    });

    act(() => {
      result.current.setTemplateWeek("tpl", 3);
    });
    expect(getTestUrl()).toBe(
      "/schedule/templates?workspace=ws&week=2027-01-13&template=tpl&templateWeek=3",
    );
    expect(result.current.templateWeek).toBe(3);

    act(() => {
      result.current.setTemplate("other");
    });
    expect(getTestUrl()).toBe("/schedule/templates?workspace=ws&week=2027-01-13&template=other");
    expect(result.current.templateWeek).toBeNull();

    act(() => {
      result.current.setTemplate(null);
    });
    expect(getTestUrl()).toBe("/schedule/templates?workspace=ws&week=2027-01-13");
  });

  it("useScheduleTemplatesUrlState: прямой вход без параметров и неверный номер недели", () => {
    setTestUrl("/schedule/templates?templateWeek=0");
    const { result } = renderHook(() => useScheduleTemplatesUrlState());
    expect(result.current).toMatchObject({
      workspaceId: null,
      weekParam: null,
      templateId: null,
      templateWeek: null,
      returnHref: "/schedule",
    });
  });

  it("useTemplateWeekActions: пять действий открывают нужную неделю и перечитывают данные", async () => {
    const ok = { status: "ok" };
    server.use(
      http.post(`${BASE}/calendar-templates/tpl/weeks`, () => HttpResponse.json(W3)),
      http.post(`${BASE}/calendar-template-weeks/w1/duplicate`, () => HttpResponse.json(W2)),
      http.post(`${BASE}/calendar-template-weeks/w1/clear`, () => HttpResponse.json(ok)),
      http.post(`${BASE}/calendar-template-weeks/w1/swap`, () => HttpResponse.json(ok)),
      http.delete(`${BASE}/calendar-template-weeks/w3`, () => HttpResponse.json(ok)),
    );
    const openWeek = vi.fn();
    const reloadWeeks = vi.fn();
    const reloadEvents = vi.fn();
    const { result } = renderHook(() =>
      useTemplateWeekActions("tpl", { openWeek, reloadWeeks, reloadEvents }),
    );

    await act(() => result.current.addWeek());
    await act(() => result.current.duplicateWeek(W1));
    await act(() => result.current.swapWeeks(W1, W3));
    await act(() => result.current.deleteWeek(W3, 3));
    expect(openWeek.mock.calls).toEqual([[3], [2], [3], [2]]);
    expect(reloadWeeks).toHaveBeenCalledTimes(4);
    expect(reloadEvents).not.toHaveBeenCalled();

    await act(() => result.current.clearWeek(W1));
    expect(openWeek).toHaveBeenCalledTimes(4);
    expect(reloadEvents).toHaveBeenCalledTimes(1);
    expect(result.current.busy).toBe(false);
    expect(errorNotifier).not.toHaveBeenCalled();
  });

  it("useTemplateWeekActions: 404 перечитывает недели, 409 — нет, неделя не открывается", async () => {
    server.use(
      http.delete(`${BASE}/calendar-template-weeks/w2`, () =>
        HttpResponse.json({ detail: "Неделя шаблона не найдена" }, { status: 404 }),
      ),
      http.delete(`${BASE}/calendar-template-weeks/w1`, () =>
        HttpResponse.json({ detail: "В шаблоне должна остаться хотя бы одна неделя" }, { status: 409 }),
      ),
    );
    const openWeek = vi.fn();
    const reloadWeeks = vi.fn();
    const { result } = renderHook(() =>
      useTemplateWeekActions("tpl", { openWeek, reloadWeeks, reloadEvents: vi.fn() }),
    );

    await act(() => result.current.deleteWeek(W2, 2));
    expect(reloadWeeks).toHaveBeenCalledTimes(1);
    await act(() => result.current.deleteWeek(W1, 1));
    expect(reloadWeeks).toHaveBeenCalledTimes(1);
    expect(openWeek).not.toHaveBeenCalled();
    expect(result.current.busy).toBe(false);
  });
});
