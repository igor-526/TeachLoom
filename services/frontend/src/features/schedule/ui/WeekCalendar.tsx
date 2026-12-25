"use client";

import { PlusOutlined } from "@ant-design/icons";
import { Tooltip } from "antd";
import FullCalendar, { type CalendarOptions, type CalendarRef } from "@fullcalendar/react";
import interactionPlugin from "@fullcalendar/react/interaction";
import ruLocale from "@fullcalendar/react/locales/ru";
import classicThemePlugin from "@fullcalendar/react/themes/classic";
import timeGridPlugin from "@fullcalendar/react/timegrid";
import { useEffect, useRef } from "react";
import type { EventContextMenu, EventTimeChange, TimeAxisBounds, WeekCalendarEvent } from "@/types/ui/schedule";
import { IconButton } from "@/ui";
import {
  formatDayHeader,
  formatTimeRange,
  isWithinOneLocalDay,
} from "../services/scheduleWeek";
import "@fullcalendar/react/skeleton.css";
import "@fullcalendar/react/themes/classic/theme.css";
import "@fullcalendar/react/themes/classic/palette.css";
import "./schedule.css";

export type WeekCalendarProps = {
  monday: Date;
  axis: TimeAxisBounds;
  events: WeekCalendarEvent[];
  onAddEvent: (date: Date) => void;
  onEventClick?: (eventId: string) => void;
  onEventTimeChange: (change: EventTimeChange) => void;
  onEventContextMenu: (menu: EventContextMenu) => void;
  /** Подпись колонки дня; по умолчанию «Пн 21.12», у шаблона — только день недели. */
  formatDayTitle?: (date: Date) => string;
};

/**
 * Опции недельного вида (design D13) без обработчиков: все 7 дней пн–вс,
 * скрытие дней не передаётся, ось — из `computeTimeAxisBounds`.
 */
export function buildWeekCalendarOptions({
  monday,
  axis,
  events,
}: Pick<WeekCalendarProps, "monday" | "axis" | "events">): CalendarOptions {
  return {
    plugins: [timeGridPlugin, interactionPlugin, classicThemePlugin],
    initialView: "timeGridWeek",
    initialDate: monday,
    headerToolbar: false,
    locale: ruLocale,
    firstDay: 1,
    allDaySlot: false,
    slotMinTime: axis.slotMinTime,
    slotMaxTime: axis.slotMaxTime,
    slotDuration: "00:30:00",
    snapDuration: "00:05:00",
    slotHeaderFormat: { hour: "2-digit", minute: "2-digit", hour12: false },
    height: "100%",
    expandRows: true,
    editable: true,
    eventResizableFromStart: true,
    eventAllow: (span) => isWithinOneLocalDay(span.start, span.end),
    events: events.map((event) => ({
      id: event.id,
      title: event.title,
      start: event.start,
      end: event.end,
      ...(event.status && {
        color: event.status.color,
        contrastColor: event.status.contrastColor,
      }),
      extendedProps: {
        comment: event.comment,
        statusName: event.status?.name,
        statusColor: event.status?.color,
        statusContrastColor: event.status?.contrastColor,
      },
    })),
  };
}

export function WeekCalendar({
  monday,
  axis,
  events,
  onAddEvent,
  onEventClick,
  onEventTimeChange,
  onEventContextMenu,
  formatDayTitle = formatDayHeader,
}: WeekCalendarProps) {
  const calendarRef = useRef<CalendarRef>(null);
  const contextMenuRef = useRef(onEventContextMenu);
  const listenersRef = useRef(new WeakMap<HTMLElement, (event: MouseEvent) => void>());
  const mondayTime = monday.getTime();

  useEffect(() => {
    contextMenuRef.current = onEventContextMenu;
  }, [onEventContextMenu]);

  useEffect(() => {
    calendarRef.current?.getApi().gotoDate(new Date(mondayTime));
  }, [mondayTime]);

  const handleTimeChange = (info: {
    event: { id: string; start: Date | null; end: Date | null };
    revert: () => void;
  }) => {
    onEventTimeChange({
      eventId: info.event.id,
      start: info.event.start,
      end: info.event.end,
      revert: info.revert,
    });
  };

  return (
    <div className="schedule-calendar" data-testid="schedule-calendar">
      <div className="schedule-calendar__inner">
        <FullCalendar
          ref={calendarRef}
          {...buildWeekCalendarOptions({ monday, axis, events })}
          dayHeaderContent={(info) => (
            <div className="schedule-day-header">
              <span className="schedule-day-header__title">{formatDayTitle(info.date)}</span>
              <IconButton
                size="small"
                tooltip="Добавить занятие"
                icon={<PlusOutlined />}
                onClick={() => onAddEvent(info.date)}
              />
            </div>
          )}
          dayHeaderDidMount={(info) => {
            // Без navLinks FullCalendar прячет содержимое заголовка (aria-hidden) и читает
            // скрытую полную дату; кнопка «+» внутри должна оставаться доступной.
            const content = Array.from(
              info.el.querySelectorAll(':scope > [aria-hidden="true"]'),
            );
            content.forEach((node) => node.removeAttribute("aria-hidden"));
            if (content.length > 0 && formatDayTitle !== formatDayHeader) {
              // Со своей подписью дня (опорная неделя шаблона) скрытая дата не должна звучать.
              Array.from(info.el.children)
                .filter((node) => !content.includes(node))
                .forEach((node) => node.setAttribute("aria-hidden", "true"));
            }
          }}
          eventInteractive={Boolean(onEventClick)}
          // Минимум для двух строк с учётом отступов и рамки FullCalendar.
          {...(onEventClick && { eventMinHeight: 34 })}
          eventClick={onEventClick ? (info) => onEventClick(info.event.id) : undefined}
          eventContent={(info) => {
            const { comment, statusName, statusColor, statusContrastColor } = info.event.extendedProps;
            const content = (
              <div className="schedule-event">
                <div className="schedule-event__head">
                  <div className="schedule-event__time">
                    {info.event.start && info.event.end
                      ? formatTimeRange(info.event.start, info.event.end)
                      : info.timeText}
                  </div>
                  {statusName && (
                    <span
                      className="schedule-event__status"
                      title={statusName}
                      style={{
                        background: statusContrastColor,
                        color: statusColor,
                      }}
                    >
                      {statusName}
                    </span>
                  )}
                </div>
                <div className="schedule-event__body">
                  <div className="schedule-event__title">{info.event.title}</div>
                  {comment && <div className="schedule-event__comment">{comment}</div>}
                </div>
              </div>
            );
            return comment && !info.isMirror ? (
              <Tooltip title={<div className="schedule-event-comment-tooltip">{comment}</div>}>
                {content}
              </Tooltip>
            ) : content;
          }}
          eventDidMount={(info) => {
            if (info.isMirror) {
              return;
            }
            const eventId = info.event.id;
            const listener = (event: MouseEvent) => {
              event.preventDefault();
              contextMenuRef.current({ eventId, left: event.clientX, top: event.clientY });
            };
            listenersRef.current.set(info.el, listener);
            info.el.addEventListener("contextmenu", listener);
          }}
          eventWillUnmount={(info) => {
            const listener = listenersRef.current.get(info.el);
            if (listener) {
              info.el.removeEventListener("contextmenu", listener);
              listenersRef.current.delete(info.el);
            }
          }}
          eventDrop={handleTimeChange}
          eventResize={handleTimeChange}
        />
      </div>
    </div>
  );
}
