import { z } from "zod";
import { apiFetch } from "@/api";
import type {
  CalendarColorDto,
  CalendarStatusOrderDto,
  CalendarStatusDto,
  CalendarStatusSettingsDto,
  SaveCalendarStatusDto,
} from "@/types/api/calendarStatuses";

const hexColor = z.string().regex(/^#[\da-f]{6}$/i);
const colorSchema = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
  color: hexColor,
  contrast_color: hexColor,
}) satisfies z.ZodType<CalendarColorDto>;

const statusSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1),
  color: z.string(),
}) satisfies z.ZodType<CalendarStatusDto>;

const settingsSchema = z.object({
  id: z.uuid(),
  key: z.literal("calendar.event_statuses"),
  name: z.string().nullable(),
  palette: z.array(colorSchema).length(4),
  no_status_color: colorSchema.extend({ code: z.literal("gray") }),
  statuses: z.array(statusSchema),
}).refine(({ statuses, palette }) => {
  const codes = new Set(palette.map(({ code }) => code));
  return codes.size === palette.length && !codes.has("gray")
    && statuses.every((status) => codes.has(status.color));
}) satisfies z.ZodType<CalendarStatusSettingsDto>;

export async function fetchCalendarStatuses(signal?: AbortSignal) {
  return settingsSchema.parse(await apiFetch("/user-settings/calendar-statuses", { signal }));
}

export async function saveCalendarStatus(settingId: string, status: SaveCalendarStatusDto) {
  return settingsSchema.parse(await apiFetch(`/user-settings/${settingId}/calendar-statuses`, {
    method: "POST",
    body: JSON.stringify(status),
  }));
}

export async function removeCalendarStatus(settingId: string, id: string) {
  return settingsSchema.parse(await apiFetch(`/user-settings/${settingId}/calendar-statuses/remove`, {
    method: "POST",
    body: JSON.stringify({ id }),
  }));
}

export async function reorderCalendarStatuses(settingId: string, ids: string[]) {
  const body: CalendarStatusOrderDto = { ids };
  return settingsSchema.parse(await apiFetch(`/user-settings/${settingId}/calendar-statuses/order`, {
    method: "POST",
    body: JSON.stringify(body),
  }));
}

/** Новый порядок UUID после переноса статуса с позиции from на позицию to или null без изменений. */
export function moveStatusIds(statuses: CalendarStatusDto[], from: number, to: number) {
  if (from === to || from < 0 || to < 0 || from >= statuses.length || to >= statuses.length) {
    return null;
  }
  const ids = statuses.map(({ id }) => id);
  const [moved] = ids.splice(from, 1);
  ids.splice(to, 0, moved);
  return ids;
}

export function statusSwatch(settings: CalendarStatusSettingsDto, status: CalendarStatusDto) {
  // При разборе ответа проверено наличие кода каждого статуса в палитре.
  return settings.palette.find(({ code }) => code === status.color)!;
}
