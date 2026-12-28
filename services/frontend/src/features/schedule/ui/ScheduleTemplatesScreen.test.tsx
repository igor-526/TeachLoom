import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfigProvider } from "antd";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppProviders } from "@/app/AppProviders";
import { server } from "@/test/msw";
import { getTestUrl, setTestUrl } from "@/test/navigation";
import type { WeekCalendarProps } from "./WeekCalendar";
import { ScheduleTemplatesScreen } from "./ScheduleTemplatesScreen";

vi.mock("next/navigation", async () => {
  const { navigationModule } = await import("@/test/navigation");
  return navigationModule;
});

const stub = vi.hoisted(() => ({ revert: vi.fn() }));

/** jsdom не даёт раскладки для DnD FullCalendar: заглушка вызывает колбэки напрямую. */
vi.mock("./WeekCalendar", () => ({
  WeekCalendar: (props: WeekCalendarProps) => {
    const { monday } = props;
    const day = (offset: number, hours = 0, minutes = 0) =>
      new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + offset, hours, minutes);
    const title = props.formatDayTitle ?? (() => "дата");
    return (
      <div data-testid="week-calendar">
        {Array.from({ length: 7 }, (_, index) => (
          <button key={index} type="button" onClick={() => props.onAddEvent(day(index))}>
            {`+ ${title(day(index))}`}
          </button>
        ))}
        {props.events.map((event) => (
          <div key={event.id} data-testid={`event-${event.id}`}>
            <span>{event.title}</span>
            <button
              type="button"
              onClick={() => props.onEventContextMenu({ eventId: event.id, left: 10, top: 20 })}
            >
              ПКМ
            </button>
            <button
              type="button"
              onClick={() =>
                props.onEventTimeChange({
                  eventId: event.id,
                  start: day(4, event.start.getHours(), event.start.getMinutes()),
                  end: day(4, event.end.getHours(), event.end.getMinutes()),
                  revert: stub.revert,
                })
              }
            >
              Перенести
            </button>
            <button
              type="button"
              onClick={() =>
                props.onEventTimeChange({
                  eventId: event.id,
                  start: event.start,
                  end: new Date(event.end.getTime() + 30 * 60 * 1000),
                  revert: stub.revert,
                })
              }
            >
              Растянуть
            </button>
          </div>
        ))}
      </div>
    );
  },
}));

const BASE = "http://api.test";
const MAIN_ID = "0c0a1e4d-2026-4c13-8013-000000000001";
const SCHOOL_ID = "11111111-1111-4111-8111-111111111111";
const IVANOV_ID = "22222222-2222-4222-8222-222222222222";
const GROUP_ID = "33333333-3333-4333-8333-333333333333";
const AUTUMN_ID = "tpl-autumn";
const QUARTER_ID = "tpl-quarter";
const EVENT_ID = "tpl-event-1";
const IVANOV = {
  id: IVANOV_ID,
  last_name: "Иванов",
  first_name: "Иван",
  middle_name: "Петрович",
  comment: "",
};
const GROUP = { id: GROUP_ID, name: "Английский A1", comment: "" };
const TIMEZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;

type Week = { id: string; template_id: string; position: number };
type TemplateEvent = {
  id: string;
  week_id: string;
  student_id: string | null;
  group_id: string | null;
  weekday: number;
  start_minute: number;
  end_minute: number;
};

type RecordedRequest = { method: string; path: string; body: unknown };

let requests: RecordedRequest[] = [];
let templates: { id: string; name: string }[] = [];
let weeks: Week[] = [];
let events: TemplateEvent[] = [];
let created = 0;
let applyResponse: () => Response = () =>
  HttpResponse.json({ created_events: 4, skipped_weeks: 1 });
let timeResponse: (event: TemplateEvent) => Response = (event) => HttpResponse.json(event);

function nextId(prefix: string): string {
  created += 1;
  return `${prefix}-new-${created}`;
}

function weekId(templateId: string, position: number): string {
  return `${templateId}-week-${position}`;
}

function weeksOf(templateId: string): Week[] {
  return weeks
    .filter((week) => week.template_id === templateId)
    .sort((a, b) => a.position - b.position);
}

function renumber(templateId: string, ordered: Week[]): void {
  weeks = [
    ...weeks.filter((week) => week.template_id !== templateId),
    ...ordered.map((week, index) => ({ ...week, position: index + 1 })),
  ];
}

function addTemplate(id: string, name: string, count: number): void {
  templates.push({ id, name });
  for (let position = 1; position <= count; position++) {
    weeks.push({ id: weekId(id, position), template_id: id, position });
  }
}

function ivanovMonday(week: string): TemplateEvent {
  return {
    id: EVENT_ID,
    week_id: week,
    student_id: IVANOV_ID,
    group_id: null,
    weekday: 1,
    start_minute: 600,
    end_minute: 660,
  };
}

async function record(request: Request): Promise<void> {
  const url = new URL(request.url);
  const text = request.method === "GET" ? "" : await request.text();
  requests.push({
    method: request.method,
    path: url.pathname,
    body: text ? (JSON.parse(text) as unknown) : null,
  });
}

function mutations(): RecordedRequest[] {
  return requests.filter((item) => item.method !== "GET");
}

function renderScreen(url: string) {
  setTestUrl(url);
  return render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <AppProviders>
        <ScheduleTemplatesScreen />
      </AppProviders>
    </ConfigProvider>,
  );
}

function selectedName(label: string): string | null {
  const root = screen.getByRole("combobox", { name: label }).closest(".ant-select");
  return root?.querySelector(".ant-select-content-has-value")?.getAttribute("title") ?? null;
}

function weekLabel(): string | null {
  return screen.queryByTestId("template-week-label")?.textContent ?? null;
}

function queryDialog(title: string): HTMLElement | null {
  return (
    screen
      .queryAllByRole("dialog")
      .find((node) => node.querySelector(".ant-modal-title")?.textContent === title) ?? null
  );
}

async function findDialog(title: string): Promise<HTMLElement> {
  return waitFor(() => {
    const dialog = queryDialog(title);
    expect(dialog).toBeTruthy();
    return dialog as HTMLElement;
  });
}

async function findConfirm(title: string): Promise<HTMLElement> {
  return waitFor(() => {
    const node = document.querySelector<HTMLElement>(".ant-modal-confirm");
    expect(node).toHaveTextContent(title);
    return node as HTMLElement;
  });
}

async function confirmClosed() {
  await waitFor(() =>
    expect(document.querySelector(".ant-modal-confirm")).not.toBeInTheDocument(),
  );
}

async function templateOption(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole("combobox", { name: "Шаблон" }));
  return waitFor(() => {
    const option = Array.from(
      document.querySelectorAll<HTMLElement>(".ant-select-item-option"),
    ).find((item) => item.querySelector(".schedule-workspace-option__name")?.textContent === name);
    expect(option).toBeTruthy();
    return option as HTMLElement;
  });
}

async function fillTime(dialog: HTMLElement, label: string, value: string) {
  const input = within(dialog).getByLabelText(label);
  fireEvent.mouseDown(input);
  fireEvent.change(input, { target: { value } });
  fireEvent.keyDown(input, { key: "Enter", code: "Enter" });
  fireEvent.blur(input);
  await waitFor(() => expect(input).toHaveValue(value));
}

function button(name: string): HTMLElement {
  return screen.getByRole("button", { name });
}

describe("ScheduleTemplatesScreen", { timeout: 15_000 }, () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = BASE;
    requests = [];
    templates = [];
    weeks = [];
    events = [];
    created = 0;
    applyResponse = () => HttpResponse.json({ created_events: 4, skipped_weeks: 1 });
    timeResponse = (event) => HttpResponse.json(event);
    stub.revert.mockReset();
    server.use(
      http.get(`${BASE}/calendar-templates`, async ({ request }) => {
        await record(request);
        return HttpResponse.json(templates);
      }),
      http.post(`${BASE}/calendar-templates`, async ({ request }) => {
        await record(request);
        const body = requests.at(-1)!.body as { name: string; weeks_count: number };
        const id = nextId("tpl");
        addTemplate(id, body.name, body.weeks_count);
        return HttpResponse.json({ id, name: body.name });
      }),
      http.post(`${BASE}/calendar-templates/:id`, async ({ request, params }) => {
        await record(request);
        const body = requests.at(-1)!.body as { name: string };
        templates = templates.map((item) =>
          item.id === params.id ? { ...item, name: body.name } : item,
        );
        return HttpResponse.json({ id: params.id, name: body.name });
      }),
      http.delete(`${BASE}/calendar-templates/:id`, async ({ request, params }) => {
        await record(request);
        templates = templates.filter((item) => item.id !== params.id);
        return HttpResponse.json({ status: "ok" });
      }),
      http.post(`${BASE}/calendar-templates/:id/apply`, async ({ request }) => {
        await record(request);
        return applyResponse();
      }),
      http.get(`${BASE}/calendar-templates/:id/weeks`, async ({ request, params }) => {
        await record(request);
        return HttpResponse.json(weeksOf(String(params.id)));
      }),
      http.post(`${BASE}/calendar-templates/:id/weeks`, async ({ request, params }) => {
        await record(request);
        const templateId = String(params.id);
        const week = { id: nextId("week"), template_id: templateId, position: 0 };
        renumber(templateId, [...weeksOf(templateId), week]);
        return HttpResponse.json(weeks.find((item) => item.id === week.id));
      }),
      http.post(`${BASE}/calendar-template-weeks/:id/duplicate`, async ({ request, params }) => {
        await record(request);
        const source = weeks.find((item) => item.id === params.id)!;
        const copy = { id: nextId("week"), template_id: source.template_id, position: 0 };
        const ordered = weeksOf(source.template_id);
        ordered.splice(source.position, 0, copy);
        renumber(source.template_id, ordered);
        events.push(
          ...events
            .filter((event) => event.week_id === source.id)
            .map((event) => ({ ...event, id: nextId("event"), week_id: copy.id })),
        );
        return HttpResponse.json(weeks.find((item) => item.id === copy.id));
      }),
      http.post(`${BASE}/calendar-template-weeks/:id/clear`, async ({ request, params }) => {
        await record(request);
        events = events.filter((event) => event.week_id !== params.id);
        return HttpResponse.json({ status: "ok" });
      }),
      http.post(`${BASE}/calendar-template-weeks/:id/swap`, async ({ request, params }) => {
        await record(request);
        const body = requests.at(-1)!.body as { other_week_id: string };
        const first = weeks.find((item) => item.id === params.id)!;
        const second = weeks.find((item) => item.id === body.other_week_id)!;
        weeks = weeks.map((item) => {
          if (item.id === first.id) return { ...item, position: second.position };
          if (item.id === second.id) return { ...item, position: first.position };
          return item;
        });
        return HttpResponse.json({ status: "ok" });
      }),
      http.delete(`${BASE}/calendar-template-weeks/:id`, async ({ request, params }) => {
        await record(request);
        const week = weeks.find((item) => item.id === params.id)!;
        renumber(
          week.template_id,
          weeksOf(week.template_id).filter((item) => item.id !== week.id),
        );
        return HttpResponse.json({ status: "ok" });
      }),
      http.get(`${BASE}/calendar-template-weeks/:id/events`, async ({ request, params }) => {
        await record(request);
        return HttpResponse.json(events.filter((event) => event.week_id === params.id));
      }),
      http.post(`${BASE}/calendar-template-weeks/:id/events`, async ({ request, params }) => {
        await record(request);
        const body = requests.at(-1)!.body as Omit<TemplateEvent, "id" | "week_id">;
        const event = { ...body, id: nextId("event"), week_id: String(params.id) };
        events.push(event);
        return HttpResponse.json(event);
      }),
      http.post(`${BASE}/calendar-template-events/:id/time`, async ({ request, params }) => {
        await record(request);
        const event = events.find((item) => item.id === params.id)!;
        return timeResponse({ ...event, ...(requests.at(-1)!.body as object) });
      }),
      http.delete(`${BASE}/calendar-template-events/:id`, async ({ request, params }) => {
        await record(request);
        events = events.filter((item) => item.id !== params.id);
        return HttpResponse.json({ status: "ok" });
      }),
      http.get(`${BASE}/calendar-workspaces`, async ({ request }) => {
        await record(request);
        return HttpResponse.json([
          { id: MAIN_ID, name: "Основной", is_main: true },
          { id: SCHOOL_ID, name: "Школа", is_main: false },
        ]);
      }),
      http.get(`${BASE}/students`, async ({ request }) => {
        await record(request);
        return HttpResponse.json([IVANOV]);
      }),
      http.get(`${BASE}/student-groups`, async ({ request }) => {
        await record(request);
        return HttpResponse.json([GROUP]);
      }),
    );
  });

  afterEach(() => {
    delete process.env.NEXT_PUBLIC_API_BASE_URL;
  });

  it("пустой список: «Создать шаблон» с числом недель по умолчанию → «Неделя 1 из 1»", async () => {
    const user = userEvent.setup();
    renderScreen(`/schedule/templates?workspace=${SCHOOL_ID}&week=2027-01-11`);

    expect(await screen.findByText("Шаблонов пока нет")).toBeInTheDocument();
    expect(weekLabel()).toBeNull();
    await user.click(screen.getByRole("button", { name: /Создать шаблон/ }));
    const dialog = await findDialog("Новый шаблон");
    expect(within(dialog).getByLabelText("Число недель")).toHaveValue("1");
    await user.type(within(dialog).getByLabelText("Наименование"), "Четверть");
    await user.click(within(dialog).getByRole("button", { name: "Создать" }));

    await waitFor(() => expect(weekLabel()).toBe("Неделя 1 из 1"));
    expect(mutations()).toEqual([
      { method: "POST", path: "/calendar-templates", body: { name: "Четверть", weeks_count: 1 } },
    ]);
    expect(getTestUrl()).toBe(
      `/schedule/templates?workspace=${SCHOOL_ID}&week=2027-01-11&template=tpl-new-1`,
    );
    expect(selectedName("Шаблон")).toBe("Четверть");
    expect(button("Удалить неделю")).toBeDisabled();
    expect(button("Поменять местами")).toBeDisabled();
    expect(button("Очистить неделю")).toBeEnabled();
    expect(screen.queryByTestId(/^event-/)).toBeNull();
  });

  it("неизвестный шаблон → первый, неверная неделя → 1; переходы пишут templateWeek, заголовки без дат", async () => {
    const user = userEvent.setup();
    addTemplate(AUTUMN_ID, "Осень", 2);
    addTemplate(QUARTER_ID, "Четверть", 1);
    events = [{ ...ivanovMonday(weekId(AUTUMN_ID, 2)) }];
    renderScreen("/schedule/templates?template=deleted&templateWeek=9");

    await waitFor(() => expect(weekLabel()).toBe("Неделя 1 из 2"));
    expect(selectedName("Шаблон")).toBe("Осень");
    expect(button("Предыдущая неделя цикла")).toBeDisabled();
    const titles = screen
      .getAllByRole("button", { name: /^\+ / })
      .map((node) => node.textContent);
    expect(titles).toEqual(["+ Пн", "+ Вт", "+ Ср", "+ Чт", "+ Пт", "+ Сб", "+ Вс"]);

    await user.click(button("Следующая неделя цикла"));
    await waitFor(() => expect(weekLabel()).toBe("Неделя 2 из 2"));
    expect(getTestUrl()).toBe(`/schedule/templates?template=${AUTUMN_ID}&templateWeek=2`);
    expect(await screen.findByText("Иванов Иван П.")).toBeInTheDocument();
    expect(button("Следующая неделя цикла")).toBeDisabled();
    expect(requests.some((item) => item.path === `/calendar-template-weeks/${weekId(AUTUMN_ID, 2)}/events`)).toBe(true);

    await user.click(await templateOption(user, "Четверть"));
    await waitFor(() => expect(getTestUrl()).toBe(`/schedule/templates?template=${QUARTER_ID}`));
    await waitFor(() => expect(weekLabel()).toBe("Неделя 1 из 1"));
    expect(mutations()).toHaveLength(0);
  });

  it("переименование и удаление шаблона: отмена без запроса, затем оставшийся и пустое состояние", async () => {
    const user = userEvent.setup();
    addTemplate(AUTUMN_ID, "Осень", 2);
    addTemplate(QUARTER_ID, "Четверть", 3);
    renderScreen(`/schedule/templates?template=${QUARTER_ID}&templateWeek=2`);
    await waitFor(() => expect(weekLabel()).toBe("Неделя 2 из 3"));

    const autumn = await templateOption(user, "Осень");
    expect(
      Array.from(document.querySelectorAll<HTMLElement>(".ant-select-item-option"), (item) =>
        item.querySelector(".schedule-workspace-option__name")?.textContent,
      ),
    ).toEqual(["Осень", "Четверть", "Добавить шаблон"]);
    expect(within(autumn).getAllByRole("button")).toHaveLength(2);
    expect(screen.queryByText(/импорт|клонир|копировать шаблон/i)).toBeNull();
    expect(screen.queryByRole("button", { name: /импорт|клонир|копировать шаблон/i })).toBeNull();

    await user.click(within(autumn).getByRole("button", { name: "Изменить" }));
    const dialog = await findDialog("Шаблон");
    expect(within(dialog).queryByLabelText("Число недель")).toBeNull();
    expect(selectedName("Шаблон")).toBe("Четверть");
    const name = within(dialog).getByLabelText("Наименование");
    await user.clear(name);
    await user.type(name, "Осень 2027");
    await user.click(within(dialog).getByRole("button", { name: "Сохранить" }));
    await waitFor(() => expect(queryDialog("Шаблон")).toBeNull());
    expect(mutations()).toEqual([
      { method: "POST", path: `/calendar-templates/${AUTUMN_ID}`, body: { name: "Осень 2027" } },
    ]);

    await user.click(
      within(await templateOption(user, "Четверть")).getByRole("button", { name: "Удалить" }),
    );
    let confirm = await findConfirm("Удалить шаблон «Четверть»?");
    expect(confirm).toHaveTextContent("Уже созданные занятия расписания не изменятся.");
    await user.click(within(confirm).getByRole("button", { name: "Отмена" }));
    await confirmClosed();
    expect(mutations()).toHaveLength(1);
    expect(selectedName("Шаблон")).toBe("Четверть");

    await user.click(
      within(await templateOption(user, "Четверть")).getByRole("button", { name: "Удалить" }),
    );
    confirm = await findConfirm("Удалить шаблон «Четверть»?");
    const remove = within(confirm).getByRole("button", { name: "Удалить" });
    expect(remove).toHaveClass("ant-btn-dangerous");
    await user.click(remove);
    await waitFor(() => expect(getTestUrl()).toBe("/schedule/templates"));
    await waitFor(() => expect(selectedName("Шаблон")).toBe("Осень 2027"));
    await waitFor(() => expect(weekLabel()).toBe("Неделя 1 из 2"));

    await user.click(
      within(await templateOption(user, "Осень 2027")).getByRole("button", { name: "Удалить" }),
    );
    confirm = await findConfirm("Удалить шаблон «Осень 2027»?");
    await user.click(within(confirm).getByRole("button", { name: "Удалить" }));
    expect(await screen.findByText("Шаблонов пока нет")).toBeInTheDocument();
    expect(weekLabel()).toBeNull();
    expect(mutations().map((item) => `${item.method} ${item.path}`)).toEqual([
      `POST /calendar-templates/${AUTUMN_ID}`,
      `DELETE /calendar-templates/${QUARTER_ID}`,
      `DELETE /calendar-templates/${AUTUMN_ID}`,
    ]);
  });

  it("вставка: копия — неделя 2, добавленная — последняя, отмена очистки без запроса", async () => {
    const user = userEvent.setup();
    addTemplate(AUTUMN_ID, "Осень", 2);
    events = [ivanovMonday(weekId(AUTUMN_ID, 1))];
    renderScreen(`/schedule/templates?template=${AUTUMN_ID}`);
    expect(await screen.findByText("Иванов Иван П.")).toBeInTheDocument();

    await user.click(button("Дублировать неделю"));
    await waitFor(() => expect(weekLabel()).toBe("Неделя 2 из 3"));
    expect(getTestUrl()).toBe(`/schedule/templates?template=${AUTUMN_ID}&templateWeek=2`);
    expect(await screen.findByText("Иванов Иван П.")).toBeInTheDocument();
    expect(weeksOf(AUTUMN_ID).map((week) => week.id)).toEqual([
      weekId(AUTUMN_ID, 1),
      "week-new-1",
      weekId(AUTUMN_ID, 2),
    ]);

    await user.click(button("Добавить неделю"));
    await waitFor(() => expect(weekLabel()).toBe("Неделя 4 из 4"));
    await waitFor(() => expect(screen.queryByText("Иванов Иван П.")).toBeNull());

    await user.click(button("Предыдущая неделя цикла"));
    await user.click(button("Предыдущая неделя цикла"));
    await waitFor(() => expect(weekLabel()).toBe("Неделя 2 из 4"));
    expect(await screen.findByText("Иванов Иван П.")).toBeInTheDocument();
    await user.click(button("Очистить неделю"));
    let confirm = await findConfirm("Очистить неделю 2?");
    expect(within(confirm).getByRole("button", { name: "Очистить" })).toHaveClass(
      "ant-btn-dangerous",
    );
    await user.click(within(confirm).getByRole("button", { name: "Отмена" }));
    await confirmClosed();
    expect(mutations().map((item) => `${item.method} ${item.path}`)).toEqual([
      `POST /calendar-template-weeks/${weekId(AUTUMN_ID, 1)}/duplicate`,
      `POST /calendar-templates/${AUTUMN_ID}/weeks`,
    ]);

    await user.click(button("Очистить неделю"));
    confirm = await findConfirm("Очистить неделю 2?");
    await user.click(within(confirm).getByRole("button", { name: "Очистить" }));
    await waitFor(() => expect(screen.queryByText("Иванов Иван П.")).toBeNull());
    expect(mutations().at(-1)).toEqual({
      method: "POST",
      path: "/calendar-template-weeks/week-new-1/clear",
      body: null,
    });
    expect(weekLabel()).toBe("Неделя 2 из 4");
  });

  it("перестановка открывает новую позицию, удаление — ту же или новую последнюю", async () => {
    const user = userEvent.setup();
    addTemplate(AUTUMN_ID, "Осень", 3);
    events = [ivanovMonday(weekId(AUTUMN_ID, 1))];
    renderScreen(`/schedule/templates?template=${AUTUMN_ID}&templateWeek=1`);
    expect(await screen.findByText("Иванов Иван П.")).toBeInTheDocument();

    await user.click(button("Поменять местами"));
    const items = await screen.findAllByRole("menuitem");
    expect(items.map((item) => item.textContent)).toEqual(["С неделей 2", "С неделей 3"]);
    await user.click(screen.getByRole("menuitem", { name: "С неделей 3" }));

    await waitFor(() => expect(weekLabel()).toBe("Неделя 3 из 3"));
    expect(getTestUrl()).toBe(`/schedule/templates?template=${AUTUMN_ID}&templateWeek=3`);
    expect(await screen.findByText("Иванов Иван П.")).toBeInTheDocument();
    expect(mutations()).toEqual([
      {
        method: "POST",
        path: `/calendar-template-weeks/${weekId(AUTUMN_ID, 1)}/swap`,
        body: { other_week_id: weekId(AUTUMN_ID, 3) },
      },
    ]);

    await user.click(button("Удалить неделю"));
    const confirm = await findConfirm("Удалить неделю 3?");
    await user.click(within(confirm).getByRole("button", { name: "Удалить" }));
    await waitFor(() => expect(weekLabel()).toBe("Неделя 2 из 2"));
    expect(getTestUrl()).toBe(`/schedule/templates?template=${AUTUMN_ID}&templateWeek=2`);
    expect(mutations().at(-1)).toEqual({
      method: "DELETE",
      path: `/calendar-template-weeks/${weekId(AUTUMN_ID, 1)}`,
      body: null,
    });
    await waitFor(() => expect(screen.queryByText("Иванов Иван П.")).toBeNull());
  });

  it("занятия: «+» у «Вт» без даты, перенос и границы — день и минуты, удаление по ПКМ", async () => {
    const user = userEvent.setup();
    addTemplate(AUTUMN_ID, "Осень", 1);
    events = [ivanovMonday(weekId(AUTUMN_ID, 1))];
    renderScreen(`/schedule/templates?template=${AUTUMN_ID}`);
    const event = await screen.findByTestId(`event-${EVENT_ID}`);

    await user.click(button("+ Вт"));
    const dialog = await findDialog("Новое занятие");
    expect(within(dialog).getByLabelText("День недели")).toHaveValue("Вторник");
    expect(within(dialog).queryByLabelText("Дата")).toBeNull();
    await user.type(within(dialog).getByRole("combobox", { name: "Ученик или группа" }), "Англ");
    await user.click(
      await waitFor(() => {
        const option = document.querySelector<HTMLElement>(
          '.ant-select-item-option[title="Г: Английский A1"]',
        );
        expect(option).toBeTruthy();
        return option as HTMLElement;
      }),
    );
    await fillTime(dialog, "Начало", "10:00");
    expect(within(dialog).getByLabelText("Окончание")).toHaveValue("11:00");
    await user.click(within(dialog).getByRole("button", { name: "Создать" }));
    await waitFor(() => expect(queryDialog("Новое занятие")).toBeNull());
    expect(mutations()).toEqual([
      {
        method: "POST",
        path: `/calendar-template-weeks/${weekId(AUTUMN_ID, 1)}/events`,
        body: { student_id: null, group_id: GROUP_ID, weekday: 2, start_minute: 600, end_minute: 660 },
      },
    ]);
    expect(await screen.findByText("Английский A1")).toBeInTheDocument();

    await user.click(within(event).getByRole("button", { name: "Перенести" }));
    await user.click(within(event).getByRole("button", { name: "Растянуть" }));
    await waitFor(() => expect(mutations()).toHaveLength(3));
    expect(mutations().slice(1)).toEqual([
      {
        method: "POST",
        path: `/calendar-template-events/${EVENT_ID}/time`,
        body: { weekday: 5, start_minute: 600, end_minute: 660 },
      },
      {
        method: "POST",
        path: `/calendar-template-events/${EVENT_ID}/time`,
        body: { weekday: 1, start_minute: 600, end_minute: 690 },
      },
    ]);
    expect(stub.revert).not.toHaveBeenCalled();

    await user.click(within(screen.getByTestId(`event-${EVENT_ID}`)).getByRole("button", { name: "ПКМ" }));
    await user.click(await screen.findByRole("menuitem", { name: "Удалить занятие" }));
    let confirm = await findConfirm("Удалить занятие?");
    await user.click(within(confirm).getByRole("button", { name: "Отмена" }));
    await confirmClosed();
    expect(mutations()).toHaveLength(3);
    await user.click(within(screen.getByTestId(`event-${EVENT_ID}`)).getByRole("button", { name: "ПКМ" }));
    await user.click(await screen.findByRole("menuitem", { name: "Удалить занятие" }));
    confirm = await findConfirm("Удалить занятие?");
    await user.click(within(confirm).getByRole("button", { name: "Удалить" }));
    await waitFor(() =>
      expect(mutations().at(-1)).toEqual({
        method: "DELETE",
        path: `/calendar-template-events/${EVENT_ID}`,
        body: null,
      }),
    );
    await waitFor(() => expect(screen.queryByTestId(`event-${EVENT_ID}`)).toBeNull());
    for (const item of mutations()) {
      expect(JSON.stringify(item.body ?? {})).not.toMatch(/starts_at|ends_at|2001/);
    }
  });

  it("ошибка переноса занятия шаблона возвращает его и показывает detail", async () => {
    const user = userEvent.setup();
    addTemplate(AUTUMN_ID, "Осень", 1);
    events = [ivanovMonday(weekId(AUTUMN_ID, 1))];
    timeResponse = () =>
      HttpResponse.json({ detail: "Занятие шаблона не найдено" }, { status: 404 });
    renderScreen(`/schedule/templates?template=${AUTUMN_ID}`);
    const event = await screen.findByTestId(`event-${EVENT_ID}`);

    await user.click(within(event).getByRole("button", { name: "Перенести" }));
    await waitFor(() => expect(stub.revert).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("Занятие шаблона не найдено")).toBeInTheDocument();
  });

  it("окно применения: исходные значения, отмена без запроса, тело запроса, итог и возврат", async () => {
    const user = userEvent.setup();
    addTemplate(AUTUMN_ID, "Осень", 2);
    const url = `/schedule/templates?workspace=${SCHOOL_ID}&week=2027-01-11&template=${AUTUMN_ID}`;
    renderScreen(url);
    await waitFor(() => expect(weekLabel()).toBe("Неделя 1 из 2"));

    await user.click(button("Применить шаблон"));
    let dialog = await findDialog("Применить шаблон «Осень»");
    await waitFor(() => expect(selectedName("Воркспейс")).toBe("Школа"));
    expect(within(dialog).getByLabelText("Число недель")).toHaveValue("2");
    expect(within(dialog).getByLabelText("Часовой пояс")).toHaveValue(TIMEZONE);
    expect(within(dialog).getByLabelText("Часовой пояс")).toHaveAttribute("readonly");
    expect(within(dialog).getByLabelText("Неделя")).toHaveValue("11.01–17.01.2027");
    expect(dialog).toHaveTextContent("пропускаются целиком");
    expect(dialog).toHaveTextContent("с недели 1 шаблона");

    await user.click(within(dialog).getByRole("combobox", { name: "Воркспейс" }));
    await user.click(
      await waitFor(() => {
        const option = document.querySelector<HTMLElement>('.ant-select-item-option[title="Основной"]');
        expect(option).toBeTruthy();
        return option as HTMLElement;
      }),
    );
    expect(selectedName("Воркспейс")).toBe("Основной");
    await user.click(within(dialog).getByRole("button", { name: "Отмена" }));
    await waitFor(() => expect(queryDialog("Применить шаблон «Осень»")).toBeNull());
    expect(mutations()).toHaveLength(0);
    expect(getTestUrl()).toBe(url);

    await user.click(button("Применить шаблон"));
    dialog = await findDialog("Применить шаблон «Осень»");
    await waitFor(() => expect(selectedName("Воркспейс")).toBe("Школа"));
    const weeksInput = within(dialog).getByLabelText("Число недель");
    await user.clear(weeksInput);
    await user.type(weeksInput, "5");
    await user.click(within(dialog).getByRole("button", { name: "Применить" }));

    expect(await screen.findByText("Создано занятий: 4. Пропущено занятых недель: 1.")).toBeInTheDocument();
    await waitFor(() => expect(queryDialog("Применить шаблон «Осень»")).toBeNull());
    expect(mutations()).toEqual([
      {
        method: "POST",
        path: `/calendar-templates/${AUTUMN_ID}/apply`,
        body: {
          workspace_id: SCHOOL_ID,
          start_week: "2027-01-11",
          weeks_count: 5,
          timezone: TIMEZONE,
        },
      },
    ]);

    await user.click(button("Следующая неделя цикла"));
    await waitFor(() => expect(weekLabel()).toBe("Неделя 2 из 2"));
    const back = screen.getByRole("link", { name: "Вернуться в расписание" });
    expect(back).toHaveAttribute("href", `/schedule?workspace=${SCHOOL_ID}&week=2027-01-11`);
    await user.click(back);
    expect(getTestUrl()).toBe(`/schedule?workspace=${SCHOOL_ID}&week=2027-01-11`);
  });

  it("прямой вход: основной воркспейс и текущая неделя, 400 оставляет окно с detail, возврат без параметров", async () => {
    const user = userEvent.setup();
    addTemplate(AUTUMN_ID, "Осень", 1);
    applyResponse = () =>
      HttpResponse.json({ detail: "В шаблоне есть занятие удалённого ученика" }, { status: 400 });
    renderScreen("/schedule/templates");
    await waitFor(() => expect(weekLabel()).toBe("Неделя 1 из 1"));
    expect(screen.getByRole("link", { name: "Вернуться в расписание" })).toHaveAttribute(
      "href",
      "/schedule",
    );

    await user.click(button("Применить шаблон"));
    const dialog = await findDialog("Применить шаблон «Осень»");
    await waitFor(() => expect(selectedName("Воркспейс")).toBe("Основной"));
    await user.click(within(dialog).getByRole("button", { name: "Применить" }));

    await waitFor(() => expect(within(dialog).getByText("Занятия не созданы")).toBeInTheDocument());
    expect(within(dialog).getByText("В шаблоне есть занятие удалённого ученика")).toBeInTheDocument();
    expect(queryDialog("Применить шаблон «Осень»")).not.toBeNull();
    const body = mutations()[0].body as { workspace_id: string; start_week: string; weeks_count: number };
    expect(body.workspace_id).toBe(MAIN_ID);
    expect(body.weeks_count).toBe(1);
    const monday = new Date();
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    const expected = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, "0")}-${String(monday.getDate()).padStart(2, "0")}`;
    expect(body.start_week).toBe(expected);
  });
});
