import { createEvent, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfigProvider } from "antd";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AppProviders } from "@/app/AppProviders";
import { settings, status } from "@/test/calendarStatuses";
import { server } from "@/test/msw";
import { SettingsScreen } from "./SettingsScreen";

const BASE = "http://api.test";
const read = `${BASE}/user-settings/calendar-statuses`;
const write = `${BASE}/user-settings/${settings.id}/calendar-statuses`;
const integration = `${BASE}/auth/integration-token`;
const noToken = http.get(integration, () => HttpResponse.json({ configured: false, issued_at: null }));

function renderSettings() {
  render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <AppProviders><SettingsScreen /></AppProviders>
    </ConfigProvider>,
  );
}

describe("Статусы занятий в календаре", { timeout: 15_000 }, () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = BASE;
    server.use(http.get(read, () => HttpResponse.json(settings)), noToken);
  });

  afterEach(() => {
    delete process.env.NEXT_PUBLIC_API_BASE_URL;
  });

  it("показывает пустой список при null в name, создаёт и изменяет через одно окно", async () => {
    const user = userEvent.setup();
    const requests: unknown[] = [];
    server.use(
      http.post(write, async ({ request }) => {
        const body = await request.json() as object;
        requests.push(body);
        return HttpResponse.json({ ...settings, statuses: [{ ...status, ...body }] });
      }),
    );
    renderSettings();
    expect(await screen.findByText("Статусов пока нет")).toBeVisible();
    expect(screen.getByRole("heading", { name: "Статусы занятий в календаре" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Добавить статус" }));
    const create = within(await screen.findByRole("dialog"));
    expect(create.queryByText("Удалить")).toBeNull();
    expect(create.queryAllByRole("radio")).toHaveLength(0);
    const colors = within(create.getByRole("group", { name: "Цвет" })).getAllByRole("button");
    expect(colors.map((button) => button.textContent)).toEqual(["Синий", "Зелёный", "Красный", "Оранжевый"]);
    expect(colors.map((button) => button.getAttribute("aria-pressed"))).toEqual(["true", "false", "false", "false"]);
    expect(colors[0]).toHaveStyle({ backgroundColor: "#1D4ED8", color: "#FFFFFF" });
    expect(colors[1].style.backgroundColor).toBe("transparent");
    expect(colors[1]).toHaveStyle({ color: "#15803D", borderColor: "#15803D" });
    fireEvent.change(create.getByRole("textbox"), { target: { value: " Проведено " } });
    await user.click(create.getByRole("button", { name: "Зелёный" }));
    expect(create.getByRole("button", { name: "Зелёный" })).toHaveAttribute("aria-pressed", "true");
    expect(create.getByRole("button", { name: "Синий" })).toHaveAttribute("aria-pressed", "false");
    await user.click(create.getByText("Сохранить"));
    await user.click(await screen.findByRole("button", { name: "Проведено" }));
    expect(requests).toEqual([{ name: "Проведено", color: "green" }]);
    const edit = within(await screen.findByRole("dialog"));
    expect(edit.getByRole("textbox")).toHaveValue("Проведено");
    expect(edit.getByRole("button", { name: "Зелёный" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.change(edit.getByRole("textbox"), { target: { value: "Отменено" } });
    edit.getByRole("button", { name: "Красный" }).focus();
    await user.keyboard(" ");
    expect(edit.getByRole("button", { name: "Красный" })).toHaveAttribute("aria-pressed", "true");
    await user.click(edit.getByText("Сохранить"));
    expect(await screen.findByRole("button", { name: "Отменено" })).toBeVisible();
    expect(requests[1]).toEqual({ id: status.id, name: "Отменено", color: "red" });
  });

  it("удаляет статус только после подтверждения", async () => {
    const user = userEvent.setup();
    const requests: unknown[] = [];
    server.use(
      http.get(read, () => HttpResponse.json({ ...settings, statuses: [status] })),
      http.post(`${write}/remove`, async ({ request }) => {
        requests.push(await request.json());
        return HttpResponse.json(settings);
      }),
    );
    renderSettings();
    await user.click(await screen.findByRole("button", { name: status.name }));
    await user.click(screen.getByText("Удалить"));
    const confirm = await screen.findByText(/будет снят со всех занятий/);
    await user.click(within(confirm.closest<HTMLElement>('[role="dialog"]')!).getByText("Отмена"));
    await waitFor(() => expect(screen.queryByText(/будет снят со всех занятий/)).toBeNull());
    expect(requests).toHaveLength(0);
    await user.click(screen.getByText("Удалить"));
    const confirmAgain = await screen.findByText(/будет снят со всех занятий/);
    await user.click(within(confirmAgain.closest<HTMLElement>('[role="dialog"]')!).getByText("Удалить"));
    expect(await screen.findByText("Статусов пока нет")).toBeVisible();
    expect(requests).toEqual([{ id: status.id }]);
  });

  it("не принимает серый в палитре, позволяет повторить загрузку и сохраняет ввод при 400", async () => {
    server.use(
      http.get(read, () => HttpResponse.json({
        ...settings, palette: [settings.no_status_color, ...settings.palette.slice(1)],
      }), { once: true }),
      http.post(write, () => HttpResponse.json({ detail: "Имя занято" }, { status: 400 })),
    );
    const user = userEvent.setup();
    renderSettings();
    await user.click(await screen.findByText("Повторить"));
    await user.click(await screen.findByRole("button", { name: "Добавить статус" }));
    await user.type(screen.getByRole("textbox"), "Дубль");
    await user.click(screen.getByText("Сохранить"));
    expect(await screen.findByText("Имя занято")).toBeInTheDocument();
    expect(screen.getByRole("textbox")).toHaveValue("Дубль");
  });
});

describe("Порядок статусов", { timeout: 15_000 }, () => {
  const statuses = ["Первый", "Второй", "Третий"].map((name, index) => ({
    ...status,
    id: `00000000-0000-4000-8000-00000000003${index}`,
    name,
  }));
  const ids = statuses.map(({ id }) => id);
  const order = `${write}/order`;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = BASE;
    server.use(http.get(read, () => HttpResponse.json({ ...settings, statuses })), noToken);
  });

  afterEach(() => {
    delete process.env.NEXT_PUBLIC_API_BASE_URL;
  });

  function names() {
    return Array.from(document.querySelectorAll(".status-settings__open")).map((node) => node.textContent);
  }

  function reorderHandler(bodies: unknown[]) {
    return http.post(order, async ({ request }) => {
      const body = await request.json() as { ids: string[] };
      bodies.push(body);
      return HttpResponse.json({
        ...settings,
        statuses: body.ids.map((id) => statuses.find((item) => item.id === id)!),
      });
    });
  }

  function dataTransfer() {
    return { effectAllowed: "", dropEffect: "", setData: () => undefined, setDragImage: () => undefined };
  }

  function rowRect(row: HTMLElement, top: number) {
    row.getBoundingClientRect = () => ({ top, height: 40, bottom: top + 40, left: 0, right: 0, width: 0, x: 0, y: top, toJSON: () => ({}) });
  }

  // В jsdom нет DragEvent: координату курсора приходится задавать у события вручную.
  function dragOver(row: HTMLElement, clientY: number) {
    const event = createEvent.dragOver(row, { dataTransfer: dataTransfer() });
    Object.defineProperty(event, "clientY", { value: clientY });
    fireEvent(row, event);
  }

  it("перетаскивание за ручку отправляет один запрос, отпускание на прежнем месте — ни одного", async () => {
    const bodies: unknown[] = [];
    server.use(reorderHandler(bodies));
    renderSettings();
    await screen.findByRole("button", { name: "Первый" });
    const rows = statuses.map(({ id }) => screen.getByTestId(`status-row-${id}`));
    rows.forEach((row, index) => rowRect(row, index * 40));
    const handle = screen.getByRole("button", { name: "Переместить статус «Первый»" });
    expect(handle).toHaveAttribute("draggable", "true");

    fireEvent.dragStart(handle, { dataTransfer: dataTransfer() });
    dragOver(rows[0], 10);
    expect(rows[0]).toHaveClass("status-settings__row--drop-before");
    fireEvent.drop(rows[0], { dataTransfer: dataTransfer() });
    fireEvent.dragEnd(handle);
    expect(bodies).toHaveLength(0);

    fireEvent.dragStart(handle, { dataTransfer: dataTransfer() });
    dragOver(rows[2], 110);
    expect(rows[2]).toHaveClass("status-settings__row--drop-after");
    fireEvent.drop(rows[2], { dataTransfer: dataTransfer() });
    await waitFor(() => expect(names()).toEqual(["Второй", "Третий", "Первый"]));
    expect(bodies).toEqual([{ ids: [ids[1], ids[2], ids[0]] }]);
  });

  it("стрелки на ручке сдвигают статус, на краях запроса нет, фокус остаётся на ручке", async () => {
    const user = userEvent.setup();
    const bodies: unknown[] = [];
    server.use(reorderHandler(bodies));
    renderSettings();
    const handle = await screen.findByRole("button", { name: "Переместить статус «Первый»" });
    handle.focus();
    await user.keyboard("{ArrowUp}");
    expect(bodies).toHaveLength(0);
    await user.keyboard("{ArrowDown}");
    await waitFor(() => expect(names()).toEqual(["Второй", "Первый", "Третий"]));
    await waitFor(() => expect(screen.getByRole("button", { name: "Переместить статус «Первый»" })).toHaveFocus());
    expect(bodies).toEqual([{ ids: [ids[1], ids[0], ids[2]] }]);
    await user.click(screen.getByRole("button", { name: "Третий" }));
    expect(within(await screen.findByRole("dialog")).getByRole("textbox")).toHaveValue("Третий");
  });

  it("при ошибке перестановки показывает detail и перечитывает справочник", async () => {
    const user = userEvent.setup();
    let reads = 0;
    server.use(
      http.get(read, () => {
        reads += 1;
        return HttpResponse.json({ ...settings, statuses: reads === 1 ? statuses : [statuses[2], statuses[0]] });
      }),
      http.post(order, () => HttpResponse.json({ detail: "Список статусов изменился, обновите страницу" }, { status: 400 })),
    );
    renderSettings();
    const handle = await screen.findByRole("button", { name: "Переместить статус «Первый»" });
    handle.focus();
    await user.keyboard("{ArrowDown}");
    expect(await screen.findByText("Список статусов изменился, обновите страницу")).toBeInTheDocument();
    await waitFor(() => expect(names()).toEqual(["Третий", "Первый"]));
    expect(reads).toBe(2);
  });
});
