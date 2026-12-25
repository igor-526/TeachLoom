import { z } from "zod";
import { apiFetch } from "@/api";
import type {
  CalendarEventCardDto,
  CalendarEventCreateRequestDto,
  CalendarEventDeleteResponseDto,
  CalendarEventDetailsRequestDto,
  CalendarEventTimeRequestDto,
} from "@/types/api/calendarEvents";
import type {
  CalendarEventFormErrors,
  CalendarEventFormValues,
  ScheduleWeekRange,
} from "@/types/ui/schedule";
import { StatusOkSchema, parseOrThrow } from "./calendarWorkspaces";

export const CALENDAR_EVENT_COMMENT_MAX_LENGTH = 2047;

export function countCommentCodePoints(value: string): number {
  return Array.from(value).length;
}

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const CalendarEventCardSchema = z.looseObject({
  id: z.string(),
  workspace_id: z.string(),
  status_id: z.uuid().nullable(),
  comment: z.string().refine(
    (value) => countCommentCodePoints(value) <= CALENDAR_EVENT_COMMENT_MAX_LENGTH,
  ).nullable(),
  student_id: z.string().nullable(),
  group_id: z.string().nullable(),
  starts_at: z.iso.datetime({ offset: true }),
  ends_at: z.iso.datetime({ offset: true }),
}) satisfies z.ZodType<CalendarEventCardDto>;

const CalendarEventsListSchema = z.array(CalendarEventCardSchema) satisfies z.ZodType<
  CalendarEventCardDto[]
>;

const EventDeleteResponseSchema =
  StatusOkSchema satisfies z.ZodType<CalendarEventDeleteResponseDto>;

function pad2(value: number): string {
  return String(Math.abs(value)).padStart(2, "0");
}

/** ISO 8601 с поясом браузера («2026-12-23T10:00:00+03:00»): backend отклоняет время без пояса. */
export function toOffsetIsoString(date: Date): string {
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? "+" : "-";
  return (
    `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}` +
    `T${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}` +
    `${sign}${pad2(Math.floor(Math.abs(offset) / 60))}:${pad2(Math.abs(offset) % 60)}`
  );
}

/** Тело изменения времени из `event.start`/`event.end` FullCalendar; `null` — время неизвестно. */
export function buildEventTimePayload(
  start: Date | null,
  end: Date | null,
): CalendarEventTimeRequestDto | null {
  if (!start || !end) {
    return null;
  }
  return { starts_at: toOffsetIsoString(start), ends_at: toOffsetIsoString(end) };
}

/** Дата колонки + «HH:mm» → момент в поясе браузера. */
export function combineDateAndTime(date: Date, time: string): Date {
  const match = TIME_PATTERN.exec(time);
  if (!match) {
    throw new Error(`Некорректное время: ${time}`);
  }
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    Number(match[1]),
    Number(match[2]),
  );
}

export const CalendarEventFormSchema = z
  .object({
    kind: z.enum(["student", "group"]),
    participantId: z
      .string()
      .nullable()
      .refine((value) => Boolean(value), "Выберите ученика или группу"),
    start: z.string().regex(TIME_PATTERN, "Укажите начало"),
    end: z.string().regex(TIME_PATTERN, "Укажите окончание"),
  })
  .refine((values) => values.end > values.start, {
    message: "Окончание должно быть позже начала",
    path: ["end"],
  }) satisfies z.ZodType<CalendarEventFormValues>;

export type CalendarEventFormValidation =
  | { ok: true; payload: CalendarEventCreateRequestDto }
  | { ok: false; errors: CalendarEventFormErrors };

export type CalendarEventFormCheck =
  | { ok: true; values: CalendarEventFormValues }
  | { ok: false; errors: CalendarEventFormErrors };

const EVENT_FORM_FIELDS = new Set<keyof CalendarEventFormErrors>([
  "participantId",
  "start",
  "end",
]);

/** Общая проверка окна занятия (расписание и шаблоны) до сборки тела запроса. */
export function checkCalendarEventForm(values: CalendarEventFormValues): CalendarEventFormCheck {
  const parsed = CalendarEventFormSchema.safeParse(values);
  if (!parsed.success) {
    const errors: CalendarEventFormErrors = {};
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as keyof CalendarEventFormErrors;
      if (EVENT_FORM_FIELDS.has(field) && !errors[field]) {
        errors[field] = issue.message;
      }
    }
    return { ok: false, errors };
  }
  return { ok: true, values: parsed.data };
}

/** Тело создания занятия расписания: время — в день колонки `date`. */
export function buildCalendarEventCreatePayload(
  values: CalendarEventFormValues,
  date: Date,
): CalendarEventCreateRequestDto {
  const { kind, participantId, start, end } = values;
  return {
    student_id: kind === "student" ? participantId : null,
    group_id: kind === "group" ? participantId : null,
    starts_at: toOffsetIsoString(combineDateAndTime(date, start)),
    ends_at: toOffsetIsoString(combineDateAndTime(date, end)),
  };
}

/** Проверка окна занятия и тело создания: время — в день колонки `date`. */
export function validateCalendarEventForm(
  values: CalendarEventFormValues,
  date: Date,
): CalendarEventFormValidation {
  const check = checkCalendarEventForm(values);
  if (!check.ok) {
    return check;
  }
  return { ok: true, payload: buildCalendarEventCreatePayload(check.values, date) };
}

export async function fetchWeekEvents(
  workspaceId: string,
  week: ScheduleWeekRange,
  signal?: AbortSignal,
): Promise<CalendarEventCardDto[]> {
  const params = new URLSearchParams({
    from: toOffsetIsoString(week.start),
    to: toOffsetIsoString(week.end),
  });
  const raw = await apiFetch<unknown>(
    `/calendar-workspaces/${encodeURIComponent(workspaceId)}/events?${params.toString()}`,
    { method: "GET", signal },
  );
  return parseOrThrow(CalendarEventsListSchema, raw);
}

export async function createCalendarEvent(
  workspaceId: string,
  payload: CalendarEventCreateRequestDto,
): Promise<CalendarEventCardDto> {
  const raw = await apiFetch<unknown>(
    `/calendar-workspaces/${encodeURIComponent(workspaceId)}/events`,
    { method: "POST", body: JSON.stringify(payload) },
  );
  return parseOrThrow(CalendarEventCardSchema, raw);
}

export async function changeCalendarEventTime(
  eventId: string,
  payload: CalendarEventTimeRequestDto,
): Promise<CalendarEventCardDto> {
  const raw = await apiFetch<unknown>(
    `/calendar-events/${encodeURIComponent(eventId)}/time`,
    { method: "POST", body: JSON.stringify(payload) },
  );
  return parseOrThrow(CalendarEventCardSchema, raw);
}

export async function deleteCalendarEvent(
  eventId: string,
): Promise<CalendarEventDeleteResponseDto> {
  const raw = await apiFetch<unknown>(`/calendar-events/${encodeURIComponent(eventId)}`, {
    method: "DELETE",
  });
  return parseOrThrow(EventDeleteResponseSchema, raw);
}

export async function changeCalendarEventStatus(eventId: string, statusId: string | null) {
  const raw = await apiFetch(`/calendar-events/${encodeURIComponent(eventId)}/status`, {
    method: "POST",
    body: JSON.stringify({ status_id: statusId }),
  });
  return parseOrThrow(CalendarEventCardSchema, raw);
}

export async function changeCalendarEventDetails(
  eventId: string,
  payload: CalendarEventDetailsRequestDto,
): Promise<CalendarEventCardDto> {
  const raw = await apiFetch<unknown>(`/calendar-events/${encodeURIComponent(eventId)}/details`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return parseOrThrow(CalendarEventCardSchema, raw);
}
