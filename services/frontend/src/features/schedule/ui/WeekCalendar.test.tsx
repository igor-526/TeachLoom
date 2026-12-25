import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { computeTimeAxisBounds, getWeekRange } from "../services/scheduleWeek";
import { WeekCalendar, buildWeekCalendarOptions } from "./WeekCalendar";

const MONDAY = new Date(2026, 11, 21);
const EVENTS = [
  {
    id: "e1",
    title: "Иванов Иван П.",
    start: new Date(2026, 11, 22, 19, 0),
    end: new Date(2026, 11, 22, 20, 15),
  },
];

describe("WeekCalendar", () => {
  it("собирает опции недели: 7 дней с понедельника, без строки «весь день», ось из computeTimeAxisBounds", () => {
    const axis = computeTimeAxisBounds(EVENTS, getWeekRange(MONDAY));
    const options = buildWeekCalendarOptions({ monday: MONDAY, axis, events: EVENTS });

    expect(axis).toEqual({ slotMinTime: "09:00:00", slotMaxTime: "21:00:00" });
    expect(options).toMatchObject({
      initialView: "timeGridWeek",
      initialDate: MONDAY,
      headerToolbar: false,
      firstDay: 1,
      allDaySlot: false,
      slotMinTime: "09:00:00",
      slotMaxTime: "21:00:00",
      slotDuration: "00:30:00",
      snapDuration: "00:05:00",
      height: "100%",
      expandRows: true,
      editable: true,
      eventResizableFromStart: true,
    });
    expect(options).not.toHaveProperty("hiddenDays");
    expect(options).not.toHaveProperty("weekends");
    expect(options.events).toEqual([
      {
        id: "e1",
        title: "Иванов Иван П.",
        start: EVENTS[0].start,
        end: EVENTS[0].end,
        extendedProps: { comment: undefined, statusName: undefined, statusColor: undefined, statusContrastColor: undefined },
      },
    ]);
  });

  it("eventAllow разрешает перенос только в пределах одного дня", () => {
    const options = buildWeekCalendarOptions({
      monday: MONDAY,
      axis: { slotMinTime: "09:00:00", slotMaxTime: "18:00:00" },
      events: [],
    });
    const allow = options.eventAllow!;
    const span = (start: Date, end: Date) =>
      ({ start, end, startStr: "", endStr: "", allDay: false }) as Parameters<typeof allow>[0];

    expect(allow(span(new Date(2026, 11, 24, 12), new Date(2026, 11, 24, 13)), null)).toBe(true);
    expect(allow(span(new Date(2026, 11, 24, 23), new Date(2026, 11, 25, 1)), null)).toBe(false);
  });

  it("рендерит семь заголовков «Пн 21.12» … «Вс 27.12» с кнопкой «+»", () => {
    const onAddEvent = vi.fn();
    render(
      <WeekCalendar
        monday={MONDAY}
        axis={{ slotMinTime: "09:00:00", slotMaxTime: "18:00:00" }}
        events={[]}
        onAddEvent={onAddEvent}
        onEventTimeChange={vi.fn()}
        onEventContextMenu={vi.fn()}
      />,
    );

    const headers = Array.from(
      screen.getByTestId("schedule-calendar").querySelectorAll(".schedule-day-header__title"),
    ).map((node) => node.textContent);
    expect(headers).toEqual([
      "Пн 21.12",
      "Вт 22.12",
      "Ср 23.12",
      "Чт 24.12",
      "Пт 25.12",
      "Сб 26.12",
      "Вс 27.12",
    ]);
    expect(screen.getAllByRole("columnheader")[0]).toHaveAccessibleName(/2026/);

    const wednesday = screen.getByText("Ср 23.12").closest(".schedule-day-header") as HTMLElement;
    fireEvent.click(within(wednesday).getByRole("button", { name: "Добавить занятие" }));
    expect(onAddEvent).toHaveBeenCalledTimes(1);
    const date = onAddEvent.mock.calls[0][0] as Date;
    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([2026, 11, 23]);
  });

  it("показывает занятие с интервалом и подписью, ПКМ передаёт ID и координаты без меню браузера", () => {
    const onEventContextMenu = vi.fn();
    render(
      <WeekCalendar
        monday={MONDAY}
        axis={{ slotMinTime: "09:00:00", slotMaxTime: "21:00:00" }}
        events={EVENTS}
        onAddEvent={vi.fn()}
        onEventTimeChange={vi.fn()}
        onEventContextMenu={onEventContextMenu}
      />,
    );

    const content = screen.getByText("Иванов Иван П.").closest(".schedule-event") as HTMLElement;
    expect(within(content).getByText("19:00–20:15")).toBeInTheDocument();

    const notPrevented = fireEvent.contextMenu(content, { clientX: 123, clientY: 456 });
    expect(notPrevented).toBe(false);
    expect(onEventContextMenu).toHaveBeenCalledWith({ eventId: "e1", left: 123, top: 456 });
  });

  it("показывает плашку статуса с title рядом со временем, без статуса плашки нет", () => {
    const onEventContextMenu = vi.fn();
    const short = { start: new Date(2026, 11, 23, 10, 0), end: new Date(2026, 11, 23, 10, 30) };
    render(
      <WeekCalendar
        monday={MONDAY}
        axis={{ slotMinTime: "09:00:00", slotMaxTime: "21:00:00" }}
        events={[
          { ...EVENTS[0], status: { name: "Проведено", color: "#15803D", contrastColor: "#FFFFFF" } },
          { ...short, id: "e2", title: "Петров Пётр", status: { name: null, color: "#475569", contrastColor: "#FFFFFF" } },
        ]}
        onAddEvent={vi.fn()}
        onEventTimeChange={vi.fn()}
        onEventContextMenu={onEventContextMenu}
      />,
    );

    const withStatus = screen.getByText("Иванов Иван П.").closest(".schedule-event") as HTMLElement;
    const badge = within(withStatus).getByText("Проведено");
    expect(badge).toHaveClass("schedule-event__status");
    expect(badge).toHaveAttribute("title", "Проведено");
    expect(badge).toHaveStyle({ background: "#FFFFFF", color: "#15803D" });
    expect(badge.parentElement).toContainElement(within(withStatus).getByText("19:00–20:15"));
    fireEvent.contextMenu(badge, { clientX: 1, clientY: 2 });
    expect(onEventContextMenu).toHaveBeenCalledWith({ eventId: "e1", left: 1, top: 2 });

    const withoutStatus = screen.getByText("Петров Пётр").closest(".schedule-event") as HTMLElement;
    expect(within(withoutStatus).getByText("10:00–10:30")).toBeInTheDocument();
    expect(withoutStatus.querySelector(".schedule-event__status")).toBeNull();
    expect(withoutStatus.querySelector("[title]")).toBeNull();
  });

  it("formatDayTitle заменяет подпись дня, «+» передаёт дату колонки", () => {
    const onAddEvent = vi.fn();
    render(
      <WeekCalendar
        monday={MONDAY}
        axis={{ slotMinTime: "09:00:00", slotMaxTime: "18:00:00" }}
        events={[]}
        formatDayTitle={(date) => `день ${date.getDay()}`}
        onAddEvent={onAddEvent}
        onEventTimeChange={vi.fn()}
        onEventContextMenu={vi.fn()}
      />,
    );

    const headers = Array.from(
      screen.getByTestId("schedule-calendar").querySelectorAll(".schedule-day-header__title"),
    ).map((node) => node.textContent);
    expect(headers).toEqual(["день 1", "день 2", "день 3", "день 4", "день 5", "день 6", "день 0"]);
    expect(screen.getAllByRole("columnheader")[0]).toHaveAccessibleName(/^день 1 /);
    expect(screen.getAllByRole("columnheader")[0]).not.toHaveAccessibleName(/2026/);

    const sunday = screen.getByText("день 0").closest(".schedule-day-header") as HTMLElement;
    fireEvent.click(within(sunday).getByRole("button", { name: "Добавить занятие" }));
    const date = onAddEvent.mock.calls[0][0] as Date;
    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([2026, 11, 27]);
  });
});
