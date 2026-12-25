import { settings, status } from "@/test/calendarStatuses";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfigProvider } from "antd";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppProviders } from "@/app/AppProviders";
import { server } from "@/test/msw";
import { getTestUrl, setTestUrl } from "@/test/navigation";
import type { WeekCalendarProps } from "./WeekCalendar";
import { ScheduleScreen } from "./ScheduleScreen";

vi.mock("next/navigation", async () => {
  const { navigationModule } = await import("@/test/navigation");
  return navigationModule;
});

const stub = vi.hoisted(() => ({ revert: vi.fn() }));

/** jsdom не даёт раскладки для DnD FullCalendar: заглушка вызывает колбэки напрямую. */
vi.mock("./WeekCalendar", async () => {
  const { formatDayHeader, formatWeekParam } = await import("../services/scheduleWeek");
  return {
    WeekCalendar: (props: WeekCalendarProps) => {
      const days = Array.from(
        { length: 7 },
        (_, index) =>
          new Date(
            props.monday.getFullYear(),
            props.monday.getMonth(),
            props.monday.getDate() + index,
          ),
      );
      return (
        <div
          data-testid="week-calendar"
          data-monday={formatWeekParam(props.monday)}
          data-axis={`${props.axis.slotMinTime}-${props.axis.slotMaxTime}`}
        >
          {days.map((day) => (
            <button key={day.getTime()} type="button" onClick={() => props.onAddEvent(day)}>
              {`+ ${formatDayHeader(day)}`}
            </button>
          ))}
          {props.events.map((event) => (
            <div key={event.id} data-testid={`event-${event.id}`} data-color={event.status?.color}>
              <button type="button" onClick={() => props.onEventClick?.(event.id)}>{event.title}</button>
              <button type="button" onClick={() => props.onEventContextMenu({ eventId: event.id, left: 10, top: 20 })}>
                ПКМ
              </button>
              <button
                type="button"
                onClick={() =>
                  props.onEventTimeChange({
                    eventId: event.id,
                    start: new Date(2026, 11, 24, 12, 0),
                    end: new Date(2026, 11, 24, 13, 0),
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
  };
});

const BASE = "http://api.test";
const MAIN_ID = "0c0a1e4d-2026-4c13-8013-000000000001";
const SCHOOL_ID = "11111111-1111-4111-8111-111111111111";
const NEW_ID = "55555555-5555-4555-8555-555555555555";
const IVANOV_ID = "22222222-2222-4222-8222-222222222222";
const GROUP_ID = "33333333-3333-4333-8333-333333333333";
const EVENT_ID = "44444444-4444-4444-8444-444444444444";
const DELETED_EVENT_ID = "66666666-6666-4666-8666-666666666666";
const MAIN = { id: MAIN_ID, name: "Основной", is_main: true };
const SCHOOL = { id: SCHOOL_ID, name: "Школа", is_main: false };
const IVANOV = {
  id: IVANOV_ID,
  last_name: "Иванов",
  first_name: "Иван",
  middle_name: "Петрович",
  comment: "",
};
const GROUP = { id: GROUP_ID, name: "Английский A1", comment: "" };

function card(id: string, studentId: string | null, start: Date, end: Date) {
  return {
    id,
    workspace_id: MAIN_ID,
    status_id: null,
    comment: null,
    student_id: studentId,
    group_id: studentId ? null : GROUP_ID,
    starts_at: start.toISOString(),
    ends_at: end.toISOString(),
  };
}

const EVENTS = [
  card(EVENT_ID, IVANOV_ID, new Date(2026, 11, 22, 10), new Date(2026, 11, 22, 11)),
  card(
    DELETED_EVENT_ID,
    "99999999-9999-4999-8999-999999999999",
    new Date(2026, 11, 23, 12),
    new Date(2026, 11, 23, 13),
  ),
];

type RecordedRequest = {
  method: string;
  path: string;
  query: Record<string, string>;
  body: unknown;
};

let requests: RecordedRequest[] = [];
let workspaces = [MAIN, SCHOOL];
let eventsResponse: () => Response = () => HttpResponse.json(EVENTS);

async function record(request: Request): Promise<void> {
  const url = new URL(request.url);
  const text = request.method === "GET" ? "" : await request.text();
  requests.push({
    method: request.method,
    path: url.pathname,
    query: Object.fromEntries(url.searchParams),
    body: text ? (JSON.parse(text) as unknown) : null,
  });
}

function mutations(): RecordedRequest[] {
  return requests.filter((item) => item.method !== "GET");
}

function eventRequests(): RecordedRequest[] {
  return requests.filter((item) => item.method === "GET" && item.path.endsWith("/events"));
}

function renderScreen(url = "/schedule?week=2026-12-21") {
  setTestUrl(url);
  return render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <AppProviders>
        <ScheduleScreen />
      </AppProviders>
    </ConfigProvider>,
  );
}

function selectedWorkspaceName(): string | null {
  const root = screen.getByRole("combobox", { name: "Воркспейс" }).closest(".ant-select");
  return root?.querySelector(".ant-select-content-has-value")?.getAttribute("title") ?? null;
}

/**
 * В тестовой среде rc-component выдаёт всем элементам один id «test-id», поэтому
 * имя окна по aria-labelledby ненадёжно: окно ищется по тексту заголовка.
 */
function queryDialog(title: string): HTMLElement | null {
  return (
    screen
      .queryAllByRole("dialog")
      .find((node) => node.querySelector(".ant-modal-title, .ant-drawer-title")?.textContent === title) ?? null
  );
}

async function findDialog(title: string): Promise<HTMLElement> {
  return waitFor(() => {
    const dialog = queryDialog(title);
    expect(dialog).toBeTruthy();
    return dialog as HTMLElement;
  });
}

async function openWorkspaceList(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("combobox", { name: "Воркспейс" }));
  return waitFor(() => {
    const options = Array.from(
      document.querySelectorAll<HTMLElement>(".ant-select-item-option"),
    );
    expect(options.length).toBeGreaterThan(0);
    return options;
  });
}

function workspaceOption(options: HTMLElement[], name: string): HTMLElement {
  const option = options.find(
    (item) => item.querySelector(".schedule-workspace-option__name")?.textContent === name,
  );
  expect(option).toBeTruthy();
  return option as HTMLElement;
}

async function findConfirm(title: string): Promise<HTMLElement> {
  return waitFor(() => {
    const node = document.querySelector<HTMLElement>(".ant-modal-confirm");
    expect(node).toHaveTextContent(title);
    return node as HTMLElement;
  });
}

async function chooseParticipant(dialog: HTMLElement, search: string, label: string) {
  const user = userEvent.setup();
  const input = within(dialog).getByRole("combobox", { name: "Ученик или группа" });
  await user.type(input, search);
  const option = await waitFor(() => {
    const options = document.querySelectorAll<HTMLElement>(".ant-select-item-option");
    expect(options).toHaveLength(1);
    expect(options[0]).toHaveAttribute("title", label);
    return options[0];
  });
  await user.click(option);
  expect(dialog.querySelector(".ant-select-content-has-value")).toHaveAttribute("title", label);
}

async function waitCalendar() {
  await screen.findByText("Иванов Иван П.");
}

async function fillTime(dialog: HTMLElement, label: string, value: string) {
  const input = within(dialog).getByLabelText(label);
  fireEvent.mouseDown(input);
  fireEvent.change(input, { target: { value } });
  fireEvent.keyDown(input, { key: "Enter", code: "Enter" });
  fireEvent.blur(input);
  await waitFor(() => expect(input).toHaveValue(value));
}

describe("ScheduleScreen", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = BASE;
    server.use(http.get(`${BASE}/user-settings/calendar-statuses`, () => HttpResponse.json(settings)));
    requests = [];
    workspaces = [MAIN, SCHOOL];
    eventsResponse = () => HttpResponse.json(EVENTS);
    stub.revert.mockReset();
    server.use(
      http.get(`${BASE}/calendar-workspaces`, async ({ request }) => {
        await record(request);
        return HttpResponse.json(workspaces);
      }),
      http.post(`${BASE}/calendar-workspaces`, async ({ request }) => {
        await record(request);
        const created = { id: NEW_ID, name: "Кружок", is_main: false };
        workspaces = [...workspaces, created];
        return HttpResponse.json(created);
      }),
      http.post(`${BASE}/calendar-workspaces/:id`, async ({ request }) => {
        await record(request);
        return HttpResponse.json({ ...SCHOOL, name: "Школа 2" });
      }),
      http.delete(`${BASE}/calendar-workspaces/:id`, async ({ request, params }) => {
        await record(request);
        workspaces = workspaces.filter((item) => item.id !== params.id);
        return HttpResponse.json({ status: "ok" });
      }),
      http.get(`${BASE}/calendar-workspaces/:id/events`, async ({ request }) => {
        await record(request);
        return eventsResponse();
      }),
      http.post(`${BASE}/calendar-workspaces/:id/events`, async ({ request }) => {
        await record(request);
        return HttpResponse.json(EVENTS[0]);
      }),
      http.post(`${BASE}/calendar-events/:id/time`, async ({ request }) => {
        await record(request);
        return HttpResponse.json(EVENTS[0]);
      }),
      http.delete(`${BASE}/calendar-events/:id`, async ({ request }) => {
        await record(request);
        return HttpResponse.json({ status: "ok" });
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

  it("открывает основной воркспейс и неделю из адреса с подписями занятий", async () => {
    renderScreen("/schedule?week=2026-12-24");
    await waitCalendar();

    expect(selectedWorkspaceName()).toBe("Основной");
    expect(screen.getByText("Ученик удалён")).toBeInTheDocument();
    expect(screen.getByTestId("week-calendar")).toHaveAttribute("data-monday", "2026-12-21");
    expect(screen.getByTestId("week-calendar")).toHaveAttribute(
      "data-axis",
      "09:00:00-18:00:00",
    );
    const [first] = eventRequests();
    expect(first.path).toBe(`/calendar-workspaces/${MAIN_ID}/events`);
    expect(new Date(first.query.from).getTime()).toBe(new Date(2026, 11, 21).getTime());
    expect(new Date(first.query.to).getTime()).toBe(new Date(2026, 11, 28).getTime());
    expect(screen.getByDisplayValue("21.12–27.12.2026")).toBeInTheDocument();
  });

  it("расширяет ось по позднему занятию недели", async () => {
    eventsResponse = () =>
      HttpResponse.json([
        card(EVENT_ID, IVANOV_ID, new Date(2026, 11, 22, 19, 0), new Date(2026, 11, 22, 20, 15)),
      ]);
    renderScreen();
    await waitCalendar();

    expect(screen.getByTestId("week-calendar")).toHaveAttribute(
      "data-axis",
      "09:00:00-21:00:00",
    );
  });

  it("неизвестный воркспейс в адресе заменяется основным", async () => {
    renderScreen("/schedule?week=2026-12-21&workspace=unknown");
    await waitCalendar();

    expect(selectedWorkspaceName()).toBe("Основной");
    expect(eventRequests().map((item) => item.path)).toEqual([
      `/calendar-workspaces/${MAIN_ID}/events`,
    ]);
  });

  it("у основного нет кнопок, у остальных — «Изменить» и «Удалить»", async () => {
    const user = userEvent.setup();
    renderScreen();
    await waitCalendar();

    const options = await openWorkspaceList(user);
    expect(
      within(workspaceOption(options, "Основной")).queryAllByRole("button"),
    ).toHaveLength(0);
    const school = workspaceOption(options, "Школа");
    expect(within(school).getByRole("button", { name: "Изменить" })).toBeInTheDocument();
    expect(within(school).getByRole("button", { name: "Удалить" })).toBeInTheDocument();
  });

  it("последний пункт без действий открывает создание без смены выбора и URL при отмене", async () => {
    const user = userEvent.setup();
    const url = `/schedule?workspace=${SCHOOL_ID}&week=2026-12-21`;
    renderScreen(url);
    await waitCalendar();
    expect(screen.queryByRole("button", { name: "Добавить воркспейс" })).toBeNull();
    const options = await openWorkspaceList(user);
    const create = workspaceOption(options, "Добавить воркспейс");
    expect(options.at(-1)).toBe(create);
    expect(within(create).queryAllByRole("button")).toHaveLength(0);
    await user.click(create);
    const dialog = await findDialog("Новый воркспейс");
    expect(selectedWorkspaceName()).toBe("Школа");
    expect(getTestUrl()).toBe(url);
    await user.click(within(dialog).getByRole("button", { name: "Отмена" }));
    await waitFor(() => expect(queryDialog("Новый воркспейс")).toBeNull());
    expect(selectedWorkspaceName()).toBe("Школа");
    expect(getTestUrl()).toBe(url);
    expect(eventRequests()).toHaveLength(1);
    expect(mutations()).toHaveLength(0);
  });

  it("выбор пункта меняет воркспейс в адресе и перезапрашивает неделю", async () => {
    const user = userEvent.setup();
    renderScreen();
    await waitCalendar();

    const options = await openWorkspaceList(user);
    await user.click(workspaceOption(options, "Школа"));

    await waitFor(() =>
      expect(getTestUrl()).toBe(`/schedule?week=2026-12-21&workspace=${SCHOOL_ID}`),
    );
    await waitFor(() =>
      expect(eventRequests().map((item) => item.path)).toEqual([
        `/calendar-workspaces/${MAIN_ID}/events`,
        `/calendar-workspaces/${SCHOOL_ID}/events`,
      ]),
    );
    expect(selectedWorkspaceName()).toBe("Школа");
  });

  it("«Изменить» открывает окно и не меняет выбор, сохранение переименовывает", async () => {
    const user = userEvent.setup();
    renderScreen();
    await waitCalendar();

    const options = await openWorkspaceList(user);
    await user.click(
      within(workspaceOption(options, "Школа")).getByRole("button", { name: "Изменить" }),
    );

    const dialog = await findDialog("Воркспейс");
    expect(within(dialog).getByLabelText("Наименование")).toHaveValue("Школа");
    expect(getTestUrl()).toBe("/schedule?week=2026-12-21");
    expect(selectedWorkspaceName()).toBe("Основной");

    const input = within(dialog).getByLabelText("Наименование");
    await user.clear(input);
    await user.type(input, "Школа 2");
    await user.click(within(dialog).getByRole("button", { name: "Сохранить" }));

    await waitFor(() =>
      expect(queryDialog("Воркспейс")).not.toBeInTheDocument(),
    );
    expect(mutations()).toEqual([
      {
        method: "POST",
        path: `/calendar-workspaces/${SCHOOL_ID}`,
        query: {},
        body: { name: "Школа 2" },
      },
    ]);
    expect(getTestUrl()).toBe("/schedule?week=2026-12-21");
    await waitFor(() =>
      expect(requests.filter((item) => item.path === "/calendar-workspaces")).toHaveLength(2),
    );
  });

  it("создание: 400 показан в окне, после успеха выбран новый воркспейс", async () => {
    const user = userEvent.setup();
    let fail = true;
    server.use(
      http.post(`${BASE}/calendar-workspaces`, async ({ request }) => {
        await record(request);
        if (fail) {
          return HttpResponse.json(
            { detail: "Воркспейс с таким наименованием уже есть" },
            { status: 400 },
          );
        }
        const created = { id: NEW_ID, name: "Кружок", is_main: false };
        workspaces = [...workspaces, created];
        return HttpResponse.json(created);
      }),
    );
    renderScreen();
    await waitCalendar();

    await user.click(workspaceOption(await openWorkspaceList(user), "Добавить воркспейс"));
    const dialog = await findDialog("Новый воркспейс");
    await user.click(within(dialog).getByRole("button", { name: "Создать" }));
    expect(await within(dialog).findByText("Введите наименование")).toBeInTheDocument();
    expect(mutations()).toHaveLength(0);

    await user.type(within(dialog).getByLabelText("Наименование"), "школа");
    await user.click(within(dialog).getByRole("button", { name: "Создать" }));
    expect(
      await within(dialog).findByText("Воркспейс с таким наименованием уже есть", {
        selector: ".ant-alert *",
      }),
    ).toBeInTheDocument();
    expect(queryDialog("Новый воркспейс")).toBeInTheDocument();

    fail = false;
    const input = within(dialog).getByLabelText("Наименование");
    await user.clear(input);
    await user.type(input, "Кружок");
    await user.click(within(dialog).getByRole("button", { name: "Создать" }));

    await waitFor(() =>
      expect(getTestUrl()).toBe(`/schedule?week=2026-12-21&workspace=${NEW_ID}`),
    );
    await waitFor(() => expect(selectedWorkspaceName()).toBe("Кружок"));
    expect(mutations().map((item) => item.body)).toEqual([{ name: "школа" }, { name: "Кружок" }]);
    await waitFor(() =>
      expect(eventRequests().map((item) => item.path)).toEqual([
        `/calendar-workspaces/${MAIN_ID}/events`,
        `/calendar-workspaces/${NEW_ID}/events`,
      ]),
    );
  });

  it("удаление выбранного воркспейса выбирает основной, отмена — без запроса", async () => {
    const user = userEvent.setup();
    renderScreen(`/schedule?week=2026-12-21&workspace=${SCHOOL_ID}`);
    await waitCalendar();
    expect(selectedWorkspaceName()).toBe("Школа");

    let options = await openWorkspaceList(user);
    await user.click(
      within(workspaceOption(options, "Школа")).getByRole("button", { name: "Удалить" }),
    );
    let confirm = await findConfirm("Удалить воркспейс «Школа»?");
    expect(confirm).toHaveTextContent("Все занятия этого воркспейса будут удалены.");
    await user.click(within(confirm).getByRole("button", { name: "Отмена" }));
    await waitFor(() =>
      expect(document.querySelector(".ant-modal-confirm")).not.toBeInTheDocument(),
    );
    expect(mutations()).toHaveLength(0);
    expect(selectedWorkspaceName()).toBe("Школа");

    options = await openWorkspaceList(user);
    await user.click(
      within(workspaceOption(options, "Школа")).getByRole("button", { name: "Удалить" }),
    );
    confirm = await findConfirm("Удалить воркспейс «Школа»?");
    await user.click(within(confirm).getByRole("button", { name: "Удалить" }));

    await waitFor(() => expect(getTestUrl()).toBe("/schedule?week=2026-12-21"));
    await waitFor(() => expect(selectedWorkspaceName()).toBe("Основной"));
    expect(mutations()).toEqual([
      { method: "DELETE", path: `/calendar-workspaces/${SCHOOL_ID}`, query: {}, body: null },
    ]);
    await waitFor(() =>
      expect(eventRequests().at(-1)?.path).toBe(`/calendar-workspaces/${MAIN_ID}/events`),
    );
  });

  it("кнопки соседних недель и выбор в DatePicker меняют week в адресе", async () => {
    const user = userEvent.setup();
    renderScreen();
    await waitCalendar();

    await user.click(screen.getByRole("button", { name: "Следующая неделя" }));
    await waitFor(() => expect(getTestUrl()).toBe("/schedule?week=2026-12-28"));
    expect(screen.getByDisplayValue("28.12.2026–03.01.2027")).toBeInTheDocument();
    await waitFor(() => expect(eventRequests()).toHaveLength(2));
    expect(new Date(eventRequests()[1].query.from).getTime()).toBe(
      new Date(2026, 11, 28).getTime(),
    );

    await user.click(screen.getByRole("button", { name: "Предыдущая неделя" }));
    await user.click(screen.getByRole("button", { name: "Предыдущая неделя" }));
    await waitFor(() => expect(getTestUrl()).toBe("/schedule?week=2026-12-14"));

    await user.click(screen.getByLabelText("Неделя"));
    const cell = await waitFor(() => {
      const node = document.querySelector<HTMLElement>('td[title="2026-12-24"]');
      expect(node).not.toBeNull();
      return node as HTMLElement;
    });
    await user.click(cell);
    await waitFor(() => expect(getTestUrl()).toBe("/schedule?week=2026-12-21"));
    expect(screen.getByDisplayValue("21.12–27.12.2026")).toBeInTheDocument();
  });

  it("«+» открывает окно с датой колонки, сохранение отправляет одно создание", async () => {
    const user = userEvent.setup();
    renderScreen();
    await waitCalendar();

    await user.click(screen.getByRole("button", { name: "+ Ср 23.12" }));
    const dialog = await findDialog("Новое занятие");
    expect(within(dialog).getByLabelText("Дата")).toHaveValue("23.12.2026");

    expect(within(dialog).queryAllByRole("radio")).toHaveLength(0);
    expect(within(dialog).getAllByRole("combobox")).toHaveLength(2);
    await chooseParticipant(dialog, "Иван", "У: Иванов Иван П");
    await fillTime(dialog, "Начало", "10:00");
    expect(within(dialog).getByLabelText("Окончание")).toHaveValue("11:00");
    await user.click(within(dialog).getByRole("button", { name: "Создать" }));

    await waitFor(() =>
      expect(queryDialog("Новое занятие")).not.toBeInTheDocument(),
    );
    const created = mutations();
    expect(created).toHaveLength(1);
    expect(created[0].method).toBe("POST");
    expect(created[0].path).toBe(`/calendar-workspaces/${MAIN_ID}/events`);
    const body = created[0].body as Record<string, string | null>;
    expect(body.student_id).toBe(IVANOV_ID);
    expect(body.group_id).toBeNull();
    expect(body.status_id).toBeNull();
    expect(body.comment).toBeNull();
    expect(new Date(body.starts_at!).getTime()).toBe(new Date(2026, 11, 23, 10).getTime());
    expect(new Date(body.ends_at!).getTime()).toBe(new Date(2026, 11, 23, 11).getTime());
    await waitFor(() => expect(eventRequests()).toHaveLength(2));
  });

  it("различает совпавшие UUID и сохраняет ручное окончание после смены начала", async () => {
    const user = userEvent.setup();
    server.use(http.get(`${BASE}/student-groups`, () => HttpResponse.json([{ ...GROUP, id: IVANOV_ID }])));
    renderScreen();
    await waitCalendar();
    await user.click(screen.getByRole("button", { name: "+ Пн 21.12" }));
    const dialog = await findDialog("Новое занятие");
    await chooseParticipant(dialog, "Иван", "У: Иванов Иван П");
    await chooseParticipant(dialog, "Англ", "Г: Английский A1");
    await fillTime(dialog, "Начало", "10:15");
    expect(within(dialog).getByLabelText("Окончание")).toHaveValue("11:15");
    await fillTime(dialog, "Окончание", "11:25");
    await fillTime(dialog, "Начало", "12:30");
    expect(within(dialog).getByLabelText("Окончание")).toHaveValue("13:30");
    await fillTime(dialog, "Окончание", "13:10");
    await user.click(within(dialog).getByRole("button", { name: "Создать" }));
    await waitFor(() => expect(mutations()).toHaveLength(1));
    const body = mutations()[0].body as Record<string, string>;
    expect(body).toMatchObject({ group_id: IVANOV_ID, student_id: null });
    expect(new Date(body.starts_at)).toEqual(new Date(2026, 11, 21, 12, 30));
    expect(new Date(body.ends_at)).toEqual(new Date(2026, 11, 21, 13, 10));
  });

  it("не переносит дату через полночь и принимает исправление на 23:55", async () => {
    const user = userEvent.setup();
    renderScreen();
    await waitCalendar();
    await user.click(screen.getByRole("button", { name: "+ Пн 21.12" }));
    const dialog = await findDialog("Новое занятие");
    await chooseParticipant(dialog, "Иван", "У: Иванов Иван П");
    await fillTime(dialog, "Начало", "23:30");
    expect(within(dialog).getByLabelText("Окончание")).toHaveValue("00:30");
    const submit = within(dialog).getByRole("button", { name: "Создать" });
    await user.click(submit);
    expect(await within(dialog).findByText("Окончание должно быть позже начала")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Дата")).toHaveValue("21.12.2026");
    expect(mutations()).toHaveLength(0);
    await fillTime(dialog, "Окончание", "23:55");
    await user.click(submit);
    await waitFor(() => expect(mutations()).toHaveLength(1));
    const body = mutations()[0].body as Record<string, string>;
    expect(new Date(body.starts_at)).toEqual(new Date(2026, 11, 21, 23, 30));
    expect(new Date(body.ends_at)).toEqual(new Date(2026, 11, 21, 23, 55));
  });

  it("окно занятия: без участника и с окончанием не позже начала запрос не уходит", async () => {
    const user = userEvent.setup();
    renderScreen();
    await waitCalendar();

    await user.click(screen.getByRole("button", { name: "+ Пн 21.12" }));
    const dialog = await findDialog("Новое занятие");
    expect(within(dialog).getByRole("combobox", { name: "Ученик или группа" })).toBeInTheDocument();
    await fillTime(dialog, "Начало", "11:00");
    await fillTime(dialog, "Окончание", "10:00");
    await user.click(within(dialog).getByRole("button", { name: "Создать" }));

    expect(await within(dialog).findByText("Выберите ученика или группу")).toBeInTheDocument();
    expect(await within(dialog).findByText("Окончание должно быть позже начала")).toBeInTheDocument();
    expect(mutations()).toHaveLength(0);
  });

  it("окно занятия показывает 400 текстом detail", async () => {
    const user = userEvent.setup();
    server.use(
      http.post(`${BASE}/calendar-workspaces/:id/events`, async ({ request }) => {
        await record(request);
        return HttpResponse.json({ detail: "Указана несуществующая группа" }, { status: 400 });
      }),
    );
    renderScreen();
    await waitCalendar();

    await user.click(screen.getByRole("button", { name: "+ Пт 25.12" }));
    const dialog = await findDialog("Новое занятие");
    await chooseParticipant(dialog, "Англ", "Г: Английский A1");
    await fillTime(dialog, "Начало", "19:00");
    await fillTime(dialog, "Окончание", "20:15");
    await user.click(within(dialog).getByRole("button", { name: "Создать" }));

    expect(
      await within(dialog).findByText("Указана несуществующая группа", {
        selector: ".ant-alert *",
      }),
    ).toBeInTheDocument();
    const body = mutations()[0].body as Record<string, string | null>;
    expect(body.group_id).toBe(GROUP_ID);
    expect(body.student_id).toBeNull();
  });

  it("подробности сохраняют черновик при ошибке и сбрасывают при смене занятия", async () => {
    const user = userEvent.setup();
    const saved = "строка\n<b>текст</b>";
    eventsResponse = () => HttpResponse.json([{ ...EVENTS[0], comment: saved }, EVENTS[1]]);
    server.use(
      http.post(`${BASE}/calendar-events/:id/details`, async ({ request }) => {
        await record(request);
        return HttpResponse.json({ detail: "Не удалось сохранить занятие" }, { status: 400 });
      }),
    );
    renderScreen();
    await waitCalendar();
    await user.click(screen.getByRole("button", { name: "Иванов Иван П." }));
    const dialog = await findDialog("Подробности занятия");
    const input = within(dialog).getByRole("textbox", { name: "Комментарий" });
    const submit = within(dialog).getByRole("button", { name: "Сохранить" });
    expect(within(dialog).getByLabelText("Время")).toHaveValue("10:00–11:00");
    expect(within(dialog).getByLabelText("Ученик или группа")).toHaveAttribute("readonly");
    expect(input).toHaveValue(saved);

    const limit = "😀".repeat(2046) + "\n";
    fireEvent.change(input, { target: { value: limit + "а" } });
    expect(submit).toBeDisabled();
    expect(mutations()).toHaveLength(0);
    fireEvent.change(input, { target: { value: limit } });
    await user.click(submit);
    expect(await within(dialog).findByText("Не удалось сохранить занятие")).toBeInTheDocument();
    expect(input).toHaveValue(limit);
    expect(mutations()).toEqual([{
      method: "POST",
      path: `/calendar-events/${EVENT_ID}/details`,
      query: {},
      body: { status_id: null, comment: limit },
    }]);

    await user.click(within(dialog).getByRole("button", { name: "Отмена" }));
    await user.click(screen.getByRole("button", { name: "Ученик удалён" }));
    expect(within(await findDialog("Подробности занятия")).getByLabelText("Комментарий")).toHaveValue("");
    await user.click(within(await findDialog("Подробности занятия")).getByRole("button", { name: "Отмена" }));
    await user.click(screen.getByRole("button", { name: "Иванов Иван П." }));
    expect(within(await findDialog("Подробности занятия")).getByLabelText("Комментарий")).toHaveValue(saved);
    expect(mutations()).toHaveLength(1);
  });

  it("меняет цвет занятия и снимает статус одним POST без подтверждения", async () => {
    const user = userEvent.setup();
    server.use(
      http.get(`${BASE}/user-settings/calendar-statuses`, () => HttpResponse.json({ ...settings, statuses: [status] })),
      http.post(`${BASE}/calendar-events/:id/status`, async ({ request }) => {
        await record(request);
        return HttpResponse.json({ ...EVENTS[0], ...(mutations().at(-1)!.body as object) });
      }),
    );
    renderScreen();
    const event = await screen.findByTestId(`event-${EVENT_ID}`);
    expect(event).toHaveAttribute("data-color", "#475569");
    await user.click(within(event).getByText("ПКМ"));
    await user.click(await screen.findByRole("menuitem", { name: status.name }));
    await waitFor(() => expect(event).toHaveAttribute("data-color", "#15803D"));
    await user.click(within(event).getByText("ПКМ"));
    expect(await screen.findByRole("menuitem", { name: status.name })).toHaveAttribute("aria-disabled", "true");
    await user.click(screen.getByRole("menuitem", { name: "Без статуса" }));
    await waitFor(() => expect(event).toHaveAttribute("data-color", "#475569"));
    expect(mutations().map((request) => request.body)).toEqual([{ status_id: status.id }, { status_id: null }]);
  });

  it("меню ПКМ показывает статусы в порядке справочника", async () => {
    const user = userEvent.setup();
    const first = { ...status, id: "00000000-0000-4000-8000-000000000041", name: "Яблоко" };
    const second = { ...status, id: "00000000-0000-4000-8000-000000000042", name: "Арбуз", color: "red" };
    server.use(
      http.get(`${BASE}/user-settings/calendar-statuses`, () => HttpResponse.json({ ...settings, statuses: [first, second] })),
    );
    renderScreen();
    const event = await screen.findByTestId(`event-${EVENT_ID}`);
    await user.click(within(event).getByText("ПКМ"));
    await screen.findByRole("menuitem", { name: "Яблоко" });
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      "Без статуса",
      "Яблоко",
      "Арбуз",
      "Удалить занятие",
    ]);
  });

  it("ПКМ → меню → подтверждение → DELETE; закрытие и отмена — без запроса", async () => {
    const user = userEvent.setup();
    renderScreen();
    await waitCalendar();

    const event = screen.getByTestId(`event-${EVENT_ID}`);
    await user.click(within(screen.getByTestId(`event-${DELETED_EVENT_ID}`)).getByRole("button", { name: "ПКМ" }));
    expect(await screen.findAllByRole("menuitem")).toHaveLength(2);
    expect(document.querySelector(".ant-modal-confirm")).toBeNull();
    await user.click(document.body);
    await waitFor(() => expect(screen.queryByRole("menuitem")).toBeNull());
    expect(document.querySelector(".ant-modal-confirm")).toBeNull();
    expect(mutations()).toHaveLength(0);
    await user.click(within(event).getByRole("button", { name: "ПКМ" }));
    await user.click(await screen.findByRole("menuitem", { name: "Удалить занятие" }));
    let confirm = await findConfirm("Удалить занятие?");
    await user.click(within(confirm).getByRole("button", { name: "Отмена" }));
    await waitFor(() =>
      expect(document.querySelector(".ant-modal-confirm")).not.toBeInTheDocument(),
    );
    expect(mutations()).toHaveLength(0);

    await user.click(within(event).getByRole("button", { name: "ПКМ" }));
    await user.click(await screen.findByRole("menuitem", { name: "Удалить занятие" }));
    confirm = await findConfirm("Удалить занятие?");
    const remove = within(confirm).getByRole("button", { name: "Удалить" });
    expect(remove).toHaveClass("ant-btn-dangerous");
    await user.click(remove);

    await waitFor(() =>
      expect(mutations()).toEqual([
        { method: "DELETE", path: `/calendar-events/${EVENT_ID}`, query: {}, body: null },
      ]),
    );
    await waitFor(() => expect(eventRequests()).toHaveLength(2));
  });

  it("перенос и изменение границ отправляют POST /calendar-events/{id}/time", async () => {
    const user = userEvent.setup();
    renderScreen();
    await waitCalendar();

    const event = screen.getByTestId(`event-${EVENT_ID}`);
    await user.click(within(event).getByRole("button", { name: "Перенести" }));
    await user.click(within(event).getByRole("button", { name: "Растянуть" }));

    await waitFor(() => expect(mutations()).toHaveLength(2));
    const [moved, resized] = mutations();
    expect(moved.path).toBe(`/calendar-events/${EVENT_ID}/time`);
    expect(resized.path).toBe(`/calendar-events/${EVENT_ID}/time`);
    const movedBody = moved.body as { starts_at: string; ends_at: string };
    expect(new Date(movedBody.starts_at).getTime()).toBe(new Date(2026, 11, 24, 12).getTime());
    expect(new Date(movedBody.ends_at).getTime()).toBe(new Date(2026, 11, 24, 13).getTime());
    const resizedBody = resized.body as { starts_at: string; ends_at: string };
    expect(new Date(resizedBody.starts_at).getTime()).toBe(new Date(2026, 11, 22, 10).getTime());
    expect(new Date(resizedBody.ends_at).getTime()).toBe(
      new Date(2026, 11, 22, 11, 30).getTime(),
    );
    expect(stub.revert).not.toHaveBeenCalled();
  });

  it("ошибка переноса возвращает занятие и перезапрашивает неделю", async () => {
    const user = userEvent.setup();
    server.use(
      http.post(`${BASE}/calendar-events/:id/time`, async ({ request }) => {
        await record(request);
        return HttpResponse.json({ detail: "Занятие не найдено" }, { status: 404 });
      }),
    );
    renderScreen();
    await waitCalendar();

    await user.click(
      within(screen.getByTestId(`event-${EVENT_ID}`)).getByRole("button", { name: "Перенести" }),
    );
    await waitFor(() => expect(stub.revert).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(eventRequests()).toHaveLength(2));
    expect(await screen.findByText("Занятие не найдено")).toBeInTheDocument();
  });

  it("ошибка загрузки занятий показывает «Повторить» вместо календаря", async () => {
    const user = userEvent.setup();
    let fail = true;
    eventsResponse = () =>
      fail
        ? HttpResponse.json({ detail: "Не удалось загрузить занятия" }, { status: 500 })
        : HttpResponse.json(EVENTS);
    renderScreen();

    const retry = await screen.findByRole("button", { name: "Повторить" });
    expect(screen.queryByTestId("week-calendar")).not.toBeInTheDocument();

    fail = false;
    await user.click(retry);
    await waitCalendar();
    expect(eventRequests()).toHaveLength(2);
  });

  it("«Шаблоны» ведёт на /schedule/templates с текущей неделей и неосновным воркспейсом", async () => {
    const user = userEvent.setup();
    const view = renderScreen();
    await waitCalendar();
    expect(screen.getByRole("link", { name: "Шаблоны" })).toHaveAttribute(
      "href",
      "/schedule/templates?week=2026-12-21",
    );
    view.unmount();

    renderScreen(`/schedule?workspace=${SCHOOL_ID}&week=2026-12-21`);
    await waitCalendar();
    const link = screen.getByRole("link", { name: "Шаблоны" });
    const href = `/schedule/templates?workspace=${SCHOOL_ID}&week=2026-12-21`;
    expect(link).toHaveAttribute("href", href);

    await user.click(link);
    expect(getTestUrl()).toBe(href);
  });
});
