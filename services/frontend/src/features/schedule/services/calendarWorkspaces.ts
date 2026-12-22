import { z } from "zod";
import { ApiClientError, apiFetch } from "@/api";
import { notifyApiError } from "@/lib/notifications";
import type {
  CalendarWorkspaceCardDto,
  CalendarWorkspaceDeleteResponseDto,
  CalendarWorkspaceWriteRequestDto,
} from "@/types/api/calendarWorkspaces";
import type { WorkspaceFormErrors, WorkspaceFormValues } from "@/types/ui/schedule";

export const WORKSPACE_NAME_MAX_LENGTH = 100;

export const INVALID_RESPONSE_MESSAGE = "Некорректный формат данных от сервера";
export const NETWORK_ERROR_MESSAGE =
  "Не удалось загрузить данные. Попробуйте ещё раз.";

export class InvalidResponseError extends Error {
  constructor(message: string = INVALID_RESPONSE_MESSAGE) {
    super(message);
    this.name = "InvalidResponseError";
  }
}

export function parseOrThrow<T>(schema: z.ZodType<T>, raw: unknown): T {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    notifyApiError(500, INVALID_RESPONSE_MESSAGE);
    throw new InvalidResponseError(INVALID_RESPONSE_MESSAGE);
  }
  return parsed.data;
}

export function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

export function isNotFoundError(error: unknown): boolean {
  return error instanceof ApiClientError && error.status === 404;
}

/** Текст ошибки для экрана; ошибки HTTP уже показаны уведомлением в `apiFetch`. */
export function resolveScheduleErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    return error.detail;
  }
  if (error instanceof z.ZodError) {
    notifyApiError(500, INVALID_RESPONSE_MESSAGE);
    return INVALID_RESPONSE_MESSAGE;
  }
  if (error instanceof InvalidResponseError) {
    return error.message;
  }
  notifyApiError(500, NETWORK_ERROR_MESSAGE);
  return NETWORK_ERROR_MESSAGE;
}

export const StatusOkSchema = z.object({
  status: z.literal("ok"),
}) satisfies z.ZodType<CalendarWorkspaceDeleteResponseDto>;

export const CalendarWorkspaceCardSchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  is_main: z.boolean(),
}) satisfies z.ZodType<CalendarWorkspaceCardDto>;

const CalendarWorkspacesListSchema = z.array(
  CalendarWorkspaceCardSchema,
) satisfies z.ZodType<CalendarWorkspaceCardDto[]>;

export const WorkspaceFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Введите наименование")
    .max(
      WORKSPACE_NAME_MAX_LENGTH,
      `Наименование — не более ${WORKSPACE_NAME_MAX_LENGTH} символов`,
    ),
}) satisfies z.ZodType<WorkspaceFormValues>;

export type WorkspaceFormValidation =
  | { ok: true; values: CalendarWorkspaceWriteRequestDto }
  | { ok: false; errors: WorkspaceFormErrors };

export function validateWorkspaceForm(
  values: WorkspaceFormValues,
): WorkspaceFormValidation {
  const parsed = WorkspaceFormSchema.safeParse(values);
  if (parsed.success) {
    return { ok: true, values: parsed.data };
  }
  return { ok: false, errors: { name: parsed.error.issues[0]?.message } };
}

/** Выбранный воркспейс: из адреса, если он есть в списке, иначе основной. */
export function resolveSelectedWorkspace(
  workspaces: CalendarWorkspaceCardDto[],
  requestedId: string | null,
): CalendarWorkspaceCardDto | null {
  const requested = requestedId
    ? workspaces.find((workspace) => workspace.id === requestedId)
    : undefined;
  return (
    requested ?? workspaces.find((workspace) => workspace.is_main) ?? workspaces[0] ?? null
  );
}

export async function fetchCalendarWorkspaces(
  signal?: AbortSignal,
): Promise<CalendarWorkspaceCardDto[]> {
  const raw = await apiFetch<unknown>("/calendar-workspaces", { method: "GET", signal });
  return parseOrThrow(CalendarWorkspacesListSchema, raw);
}

export async function createCalendarWorkspace(
  payload: CalendarWorkspaceWriteRequestDto,
): Promise<CalendarWorkspaceCardDto> {
  const raw = await apiFetch<unknown>("/calendar-workspaces", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return parseOrThrow(CalendarWorkspaceCardSchema, raw);
}

export async function renameCalendarWorkspace(
  workspaceId: string,
  payload: CalendarWorkspaceWriteRequestDto,
): Promise<CalendarWorkspaceCardDto> {
  const raw = await apiFetch<unknown>(
    `/calendar-workspaces/${encodeURIComponent(workspaceId)}`,
    { method: "POST", body: JSON.stringify(payload) },
  );
  return parseOrThrow(CalendarWorkspaceCardSchema, raw);
}

export async function deleteCalendarWorkspace(
  workspaceId: string,
): Promise<CalendarWorkspaceDeleteResponseDto> {
  const raw = await apiFetch<unknown>(
    `/calendar-workspaces/${encodeURIComponent(workspaceId)}`,
    { method: "DELETE" },
  );
  return parseOrThrow(StatusOkSchema, raw);
}
