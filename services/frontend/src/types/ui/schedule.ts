import type { CalendarEventCardDto } from "../api/calendarEvents";
import type { CalendarWorkspaceCardDto } from "../api/calendarWorkspaces";

/** Неделя `[понедельник 00:00, следующий понедельник 00:00)` в поясе браузера. */
export type ScheduleWeekRange = {
  start: Date;
  end: Date;
};

/** Границы оси времени для одноимённых опций FullCalendar, формат `HH:mm:ss`. */
export type TimeAxisBounds = {
  slotMinTime: string;
  slotMaxTime: string;
};

/** Состояние адреса `/schedule?workspace=&week=`. */
export type ScheduleUrlState = {
  /** UUID из адреса как есть; `null` — параметра нет. */
  workspaceId: string | null;
  /** Понедельник показанной недели, 00:00 в поясе браузера. */
  monday: Date;
};

export type EventContextMenu = {
  eventId: string;
  left: number;
  top: number;
};

export type WorkspaceFormValues = {
  name: string;
};

export type WorkspaceFormErrors = Partial<Record<"name", string>>;

export type WorkspaceModalState =
  | { mode: "create" }
  | { mode: "edit"; workspace: CalendarWorkspaceCardDto };

export type ParticipantKind = "student" | "group";

/** Время — `HH:mm` в день колонки; пустая строка — не выбрано. */
export type CalendarEventFormValues = {
  kind: ParticipantKind;
  participantId: string | null;
  start: string;
  end: string;
};

export type CalendarEventFormErrors = Partial<
  Record<"participantId" | "start" | "end", string>
>;

export type CalendarEventEditorState =
  | { mode: "create"; date: Date }
  | { mode: "details"; event: CalendarEventCardDto };

/** Занятие в виде, готовом для недельного календаря. */
export type WeekCalendarEvent = {
  /** Оформление по статусу; name равно null у занятия без статуса (плашка не выводится). */
  comment?: string | null;
  status?: { name: string | null; color: string; contrastColor: string };
  id: string;
  title: string;
  start: Date;
  end: Date;
};

/** Новое время занятия после переноса или изменения границ. */
export type EventTimeChange = {
  eventId: string;
  start: Date | null;
  end: Date | null;
  /** Вернуть занятие на прежнее место (FullCalendar `revert`). */
  revert: () => void;
};
