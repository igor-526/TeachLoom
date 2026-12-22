import { z } from "zod";
import { apiFetch } from "@/api";
import type {
  CalendarTemplateWeekCardDto,
  CalendarTemplateWeekStatusResponseDto,
  CalendarTemplateWeekSwapRequestDto,
} from "@/types/api/calendarTemplateWeeks";
import { StatusOkSchema, parseOrThrow } from "./calendarWorkspaces";

export const CalendarTemplateWeekCardSchema = z.looseObject({
  id: z.string(),
  template_id: z.string(),
  position: z.number().int().positive(),
}) satisfies z.ZodType<CalendarTemplateWeekCardDto>;

const CalendarTemplateWeeksListSchema = z.array(
  CalendarTemplateWeekCardSchema,
) satisfies z.ZodType<CalendarTemplateWeekCardDto[]>;

const WeekStatusResponseSchema =
  StatusOkSchema satisfies z.ZodType<CalendarTemplateWeekStatusResponseDto>;

/** Неделя цикла по номеру из адреса; нет такого номера — первая. */
export function resolveTemplateWeek(
  weeks: CalendarTemplateWeekCardDto[],
  requestedPosition: number | null,
): CalendarTemplateWeekCardDto | null {
  const requested =
    requestedPosition === null
      ? undefined
      : weeks.find((week) => week.position === requestedPosition);
  return requested ?? weeks[0] ?? null;
}

function weekPath(weekId: string): string {
  return `/calendar-template-weeks/${encodeURIComponent(weekId)}`;
}

export async function fetchTemplateWeeks(
  templateId: string,
  signal?: AbortSignal,
): Promise<CalendarTemplateWeekCardDto[]> {
  const raw = await apiFetch<unknown>(
    `/calendar-templates/${encodeURIComponent(templateId)}/weeks`,
    { method: "GET", signal },
  );
  return parseOrThrow(CalendarTemplateWeeksListSchema, raw);
}

/** Новая пустая неделя — в конец цикла. */
export async function addTemplateWeek(templateId: string): Promise<CalendarTemplateWeekCardDto> {
  const raw = await apiFetch<unknown>(
    `/calendar-templates/${encodeURIComponent(templateId)}/weeks`,
    { method: "POST" },
  );
  return parseOrThrow(CalendarTemplateWeekCardSchema, raw);
}

/** Копия с занятиями — сразу после оригинала. */
export async function duplicateTemplateWeek(
  weekId: string,
): Promise<CalendarTemplateWeekCardDto> {
  const raw = await apiFetch<unknown>(`${weekPath(weekId)}/duplicate`, { method: "POST" });
  return parseOrThrow(CalendarTemplateWeekCardSchema, raw);
}

export async function clearTemplateWeek(
  weekId: string,
): Promise<CalendarTemplateWeekStatusResponseDto> {
  const raw = await apiFetch<unknown>(`${weekPath(weekId)}/clear`, { method: "POST" });
  return parseOrThrow(WeekStatusResponseSchema, raw);
}

export async function swapTemplateWeeks(
  weekId: string,
  otherWeekId: string,
): Promise<CalendarTemplateWeekStatusResponseDto> {
  const payload: CalendarTemplateWeekSwapRequestDto = { other_week_id: otherWeekId };
  const raw = await apiFetch<unknown>(`${weekPath(weekId)}/swap`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return parseOrThrow(WeekStatusResponseSchema, raw);
}

export async function deleteTemplateWeek(
  weekId: string,
): Promise<CalendarTemplateWeekStatusResponseDto> {
  const raw = await apiFetch<unknown>(weekPath(weekId), { method: "DELETE" });
  return parseOrThrow(WeekStatusResponseSchema, raw);
}
