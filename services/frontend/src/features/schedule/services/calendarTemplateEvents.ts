import { z } from "zod";
import { apiFetch } from "@/api";
import type {
  CalendarTemplateEventCardDto,
  CalendarTemplateEventCreateRequestDto,
  CalendarTemplateEventDeleteResponseDto,
  CalendarTemplateEventTimeDto,
  CalendarTemplateEventTimeRequestDto,
} from "@/types/api/calendarTemplateEvents";
import type { CalendarEventFormValues, WeekCalendarEvent } from "@/types/ui/schedule";
import { combineDateAndTime } from "./calendarEvents";
import { StatusOkSchema, parseOrThrow } from "./calendarWorkspaces";
import { formatEventParticipant, type ScheduleParticipants } from "./participants";
import { addLocalDays, isWithinOneLocalDay, startOfLocalDay } from "./scheduleWeek";

/**
 * Опорная неделя отображения шаблона (design D7): понедельник 01.01.2001. Нужна только
 * недельной сетке и не уходит ни в адрес, ни в форму, ни в тела запросов.
 */
export const TEMPLATE_REFERENCE_MONDAY = new Date(2001, 0, 1);

const MINUTES_PER_DAY = 24 * 60;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const WEEKDAY_FULL = [
  "Понедельник",
  "Вторник",
  "Среда",
  "Четверг",
  "Пятница",
  "Суббота",
  "Воскресенье",
];

export const CalendarTemplateEventCardSchema = z.looseObject({
  id: z.string(),
  week_id: z.string(),
  student_id: z.string().nullable(),
  group_id: z.string().nullable(),
  weekday: z.number().int().min(1).max(7),
  start_minute: z.number().int().min(0).max(MINUTES_PER_DAY - 1),
  end_minute: z.number().int().min(1).max(MINUTES_PER_DAY),
}) satisfies z.ZodType<CalendarTemplateEventCardDto>;

const CalendarTemplateEventsListSchema = z.array(
  CalendarTemplateEventCardSchema,
) satisfies z.ZodType<CalendarTemplateEventCardDto[]>;

const TemplateEventDeleteResponseSchema =
  StatusOkSchema satisfies z.ZodType<CalendarTemplateEventDeleteResponseDto>;

/** День недели по ISO (1 — понедельник) → полночь этого дня опорной недели. */
export function templateWeekdayDate(weekday: number): Date {
  return addLocalDays(TEMPLATE_REFERENCE_MONDAY, weekday - 1);
}

/** Время занятия шаблона → начало и окончание в опорной неделе; `1440` — следующая полночь. */
export function templateTimeToDates(time: CalendarTemplateEventTimeDto): {
  start: Date;
  end: Date;
} {
  const day = templateWeekdayDate(time.weekday);
  const at = (minutes: number) =>
    new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes);
  return { start: at(time.start_minute), end: at(time.end_minute) };
}

/**
 * Начало и окончание в опорной неделе → день недели и минуты; `null` — вне
 * опорной недели или не в пределах одних суток.
 */
export function datesToTemplateTime(start: Date, end: Date): CalendarTemplateEventTimeDto | null {
  const day = startOfLocalDay(start);
  const weekday =
    Math.round((day.getTime() - TEMPLATE_REFERENCE_MONDAY.getTime()) / MS_PER_DAY) + 1;
  if (weekday < 1 || weekday > 7 || !isWithinOneLocalDay(start, end)) {
    return null;
  }
  const minutesOf = (date: Date) => date.getHours() * 60 + date.getMinutes();
  const endMinute =
    end.getTime() === addLocalDays(day, 1).getTime() ? MINUTES_PER_DAY : minutesOf(end);
  return { weekday, start_minute: minutesOf(start), end_minute: endMinute };
}

/** Тело изменения времени из `event.start`/`event.end` FullCalendar; `null` — время неизвестно. */
export function buildTemplateEventTimePayload(
  start: Date | null,
  end: Date | null,
): CalendarTemplateEventTimeRequestDto | null {
  return start && end ? datesToTemplateTime(start, end) : null;
}

/** Тело создания занятия шаблона из проверенной формы и дня колонки опорной недели. */
export function buildTemplateEventCreatePayload(
  values: CalendarEventFormValues,
  date: Date,
): CalendarTemplateEventCreateRequestDto {
  const time = datesToTemplateTime(
    combineDateAndTime(date, values.start),
    combineDateAndTime(date, values.end),
  );
  if (time === null) {
    throw new Error(`Некорректное время занятия шаблона: ${values.start}–${values.end}`);
  }
  return {
    student_id: values.kind === "student" ? values.participantId : null,
    group_id: values.kind === "group" ? values.participantId : null,
    ...time,
  };
}

/** Полное название дня для поля «День недели»: «Понедельник» … «Воскресенье». */
export function formatTemplateWeekday(date: Date): string {
  return WEEKDAY_FULL[(date.getDay() + 6) % 7];
}

export function buildTemplateWeekCalendarEvents(
  events: CalendarTemplateEventCardDto[],
  participants: ScheduleParticipants,
): WeekCalendarEvent[] {
  return events.map((event) => ({
    id: event.id,
    title: formatEventParticipant(event, participants),
    ...templateTimeToDates(event),
  }));
}

export async function fetchTemplateWeekEvents(
  weekId: string,
  signal?: AbortSignal,
): Promise<CalendarTemplateEventCardDto[]> {
  const raw = await apiFetch<unknown>(
    `/calendar-template-weeks/${encodeURIComponent(weekId)}/events`,
    { method: "GET", signal },
  );
  return parseOrThrow(CalendarTemplateEventsListSchema, raw);
}

export async function createTemplateEvent(
  weekId: string,
  payload: CalendarTemplateEventCreateRequestDto,
): Promise<CalendarTemplateEventCardDto> {
  const raw = await apiFetch<unknown>(
    `/calendar-template-weeks/${encodeURIComponent(weekId)}/events`,
    { method: "POST", body: JSON.stringify(payload) },
  );
  return parseOrThrow(CalendarTemplateEventCardSchema, raw);
}

export async function changeTemplateEventTime(
  eventId: string,
  payload: CalendarTemplateEventTimeRequestDto,
): Promise<CalendarTemplateEventCardDto> {
  const raw = await apiFetch<unknown>(
    `/calendar-template-events/${encodeURIComponent(eventId)}/time`,
    { method: "POST", body: JSON.stringify(payload) },
  );
  return parseOrThrow(CalendarTemplateEventCardSchema, raw);
}

export async function deleteTemplateEvent(
  eventId: string,
): Promise<CalendarTemplateEventDeleteResponseDto> {
  const raw = await apiFetch<unknown>(
    `/calendar-template-events/${encodeURIComponent(eventId)}`,
    { method: "DELETE" },
  );
  return parseOrThrow(TemplateEventDeleteResponseSchema, raw);
}
