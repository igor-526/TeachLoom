import { z } from "zod";
import { apiFetch } from "@/api";
import type {
  CalendarTemplateApplyRequestDto,
  CalendarTemplateApplyResponseDto,
  CalendarTemplateCardDto,
  CalendarTemplateCreateRequestDto,
  CalendarTemplateDeleteResponseDto,
  CalendarTemplateRenameRequestDto,
} from "@/types/api/calendarTemplates";
import type {
  TemplateApplyFormErrors,
  TemplateApplyFormValues,
  TemplateFormErrors,
  TemplateFormValues,
  TemplateModalState,
} from "@/types/ui/scheduleTemplates";
import { StatusOkSchema, parseOrThrow } from "./calendarWorkspaces";
import { formatWeekParam } from "./scheduleWeek";

export const TEMPLATE_NAME_MAX_LENGTH = 100;
/** Предел числа недель и в шаблоне, и в применении (design D1). */
export const TEMPLATE_WEEKS_MAX = 52;

export const SCHEDULE_PATH = "/schedule";
export const SCHEDULE_TEMPLATES_PATH = "/schedule/templates";
export const WORKSPACE_QUERY_PARAM = "workspace";
export const WEEK_QUERY_PARAM = "week";
export const TEMPLATE_QUERY_PARAM = "template";
export const TEMPLATE_WEEK_QUERY_PARAM = "templateWeek";

const TEMPLATE_WEEKS_MESSAGE = `Число недель — от 1 до ${TEMPLATE_WEEKS_MAX}`;
const TEMPLATE_WEEK_PARAM_PATTERN = /^[1-9]\d*$/;

export const CalendarTemplateCardSchema = z.looseObject({
  id: z.string(),
  name: z.string(),
}) satisfies z.ZodType<CalendarTemplateCardDto>;

const CalendarTemplatesListSchema = z.array(
  CalendarTemplateCardSchema,
) satisfies z.ZodType<CalendarTemplateCardDto[]>;

const TemplateDeleteResponseSchema =
  StatusOkSchema satisfies z.ZodType<CalendarTemplateDeleteResponseDto>;

export const CalendarTemplateApplyResponseSchema = z.object({
  created_events: z.number().int().nonnegative(),
  skipped_weeks: z.number().int().nonnegative(),
}) satisfies z.ZodType<CalendarTemplateApplyResponseDto>;

const WeeksCountSchema = z
  .number({ error: TEMPLATE_WEEKS_MESSAGE })
  .int(TEMPLATE_WEEKS_MESSAGE)
  .min(1, TEMPLATE_WEEKS_MESSAGE)
  .max(TEMPLATE_WEEKS_MAX, TEMPLATE_WEEKS_MESSAGE);

const TemplateNameSchema = z
  .string()
  .trim()
  .min(1, "Введите наименование")
  .max(TEMPLATE_NAME_MAX_LENGTH, `Наименование — не более ${TEMPLATE_NAME_MAX_LENGTH} символов`);

export const TemplateCreateFormSchema = z.object({
  name: TemplateNameSchema,
  weeksCount: WeeksCountSchema,
}) satisfies z.ZodType<TemplateFormValues>;

export const TemplateRenameFormSchema = z.object({
  name: TemplateNameSchema,
});

export const TemplateApplyFormSchema = z.object({
  workspaceId: z.string({ error: "Выберите воркспейс" }).min(1, "Выберите воркспейс"),
  monday: z.date(),
  weeksCount: WeeksCountSchema,
}) satisfies z.ZodType<TemplateApplyFormValues>;

export type TemplateWritePayload =
  | CalendarTemplateCreateRequestDto
  | CalendarTemplateRenameRequestDto;

export type TemplateFormValidation =
  | { ok: true; payload: TemplateWritePayload }
  | { ok: false; errors: TemplateFormErrors };

export type TemplateApplyFormValidation =
  | { ok: true; payload: CalendarTemplateApplyRequestDto }
  | { ok: false; errors: TemplateApplyFormErrors };

function collectErrors<F extends string>(
  issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>,
  fields: ReadonlyArray<F>,
): Partial<Record<F, string>> {
  const errors: Partial<Record<F, string>> = {};
  for (const issue of issues) {
    const field = issue.path[0] as F;
    if (fields.includes(field) && !errors[field]) {
      errors[field] = issue.message;
    }
  }
  return errors;
}

/** Окно шаблона: при создании — наименование и число недель, при изменении — только наименование. */
export function validateTemplateForm(
  values: TemplateFormValues,
  mode: TemplateModalState["mode"],
): TemplateFormValidation {
  if (mode === "edit") {
    const parsed = TemplateRenameFormSchema.safeParse({ name: values.name });
    return parsed.success
      ? { ok: true, payload: { name: parsed.data.name } }
      : { ok: false, errors: collectErrors(parsed.error.issues, ["name"]) };
  }
  const parsed = TemplateCreateFormSchema.safeParse(values);
  return parsed.success
    ? { ok: true, payload: { name: parsed.data.name, weeks_count: parsed.data.weeksCount } }
    : { ok: false, errors: collectErrors(parsed.error.issues, ["name", "weeksCount"]) };
}

/** Имя пояса браузера (IANA): недели и время применения считаются в нём. */
export function getBrowserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** Окно применения → тело `POST /calendar-templates/{id}/apply`. */
export function validateTemplateApplyForm(
  values: TemplateApplyFormValues,
  timezone: string,
): TemplateApplyFormValidation {
  const parsed = TemplateApplyFormSchema.safeParse(values);
  if (!parsed.success) {
    return {
      ok: false,
      errors: collectErrors(parsed.error.issues, ["workspaceId", "weeksCount"]),
    };
  }
  return {
    ok: true,
    payload: {
      workspace_id: parsed.data.workspaceId,
      start_week: formatWeekParam(parsed.data.monday),
      weeks_count: parsed.data.weeksCount,
      timezone,
    },
  };
}

/** Разовый итог применения: история применений не хранится. */
export function formatApplyResult(result: CalendarTemplateApplyResponseDto): string {
  return `Создано занятий: ${result.created_events}. Пропущено занятых недель: ${result.skipped_weeks}.`;
}

/** `?templateWeek=` → номер недели цикла; пусто или не целое положительное — `null`. */
export function parseTemplateWeekParam(raw: string | null): number | null {
  return raw && TEMPLATE_WEEK_PARAM_PATTERN.test(raw) ? Number(raw) : null;
}

/** Выбранный шаблон: из адреса, если он есть в списке, иначе первый. */
export function resolveSelectedTemplate(
  templates: CalendarTemplateCardDto[],
  requestedId: string | null,
): CalendarTemplateCardDto | null {
  const requested = requestedId
    ? templates.find((template) => template.id === requestedId)
    : undefined;
  return requested ?? templates[0] ?? null;
}

/** Ссылка «Шаблоны»: `workspace` — только неосновной (`null` — основной), `week` — показанная неделя. */
export function buildTemplatesHref(workspaceId: string | null, monday: Date): string {
  const params = new URLSearchParams();
  if (workspaceId) {
    params.set(WORKSPACE_QUERY_PARAM, workspaceId);
  }
  params.set(WEEK_QUERY_PARAM, formatWeekParam(monday));
  return `${SCHEDULE_TEMPLATES_PATH}?${params.toString()}`;
}

/** Возврат в расписание с исходными `workspace`/`week`: отсутствующие параметры не добавляются. */
export function buildScheduleReturnHref(
  workspaceParam: string | null,
  weekParam: string | null,
): string {
  const params = new URLSearchParams();
  if (workspaceParam) {
    params.set(WORKSPACE_QUERY_PARAM, workspaceParam);
  }
  if (weekParam) {
    params.set(WEEK_QUERY_PARAM, weekParam);
  }
  const query = params.toString();
  return query ? `${SCHEDULE_PATH}?${query}` : SCHEDULE_PATH;
}

export async function fetchCalendarTemplates(
  signal?: AbortSignal,
): Promise<CalendarTemplateCardDto[]> {
  const raw = await apiFetch<unknown>("/calendar-templates", { method: "GET", signal });
  return parseOrThrow(CalendarTemplatesListSchema, raw);
}

export async function createCalendarTemplate(
  payload: CalendarTemplateCreateRequestDto,
): Promise<CalendarTemplateCardDto> {
  const raw = await apiFetch<unknown>("/calendar-templates", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return parseOrThrow(CalendarTemplateCardSchema, raw);
}

export async function renameCalendarTemplate(
  templateId: string,
  payload: CalendarTemplateRenameRequestDto,
): Promise<CalendarTemplateCardDto> {
  const raw = await apiFetch<unknown>(
    `/calendar-templates/${encodeURIComponent(templateId)}`,
    { method: "POST", body: JSON.stringify(payload) },
  );
  return parseOrThrow(CalendarTemplateCardSchema, raw);
}

export async function deleteCalendarTemplate(
  templateId: string,
): Promise<CalendarTemplateDeleteResponseDto> {
  const raw = await apiFetch<unknown>(
    `/calendar-templates/${encodeURIComponent(templateId)}`,
    { method: "DELETE" },
  );
  return parseOrThrow(TemplateDeleteResponseSchema, raw);
}

export async function applyCalendarTemplate(
  templateId: string,
  payload: CalendarTemplateApplyRequestDto,
): Promise<CalendarTemplateApplyResponseDto> {
  const raw = await apiFetch<unknown>(
    `/calendar-templates/${encodeURIComponent(templateId)}/apply`,
    { method: "POST", body: JSON.stringify(payload) },
  );
  return parseOrThrow(CalendarTemplateApplyResponseSchema, raw);
}
