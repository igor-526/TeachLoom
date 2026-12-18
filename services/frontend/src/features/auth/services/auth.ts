import { z } from "zod";
import { ApiClientError, apiFetch, attemptAuthRefresh } from "@/api";
import type {
  AuthActionDto,
  AuthStatusDto,
  TeacherLoginRequestDto,
} from "@/types/api/auth";

export const INVALID_AUTH_RESPONSE_MESSAGE =
  "Некорректный формат ответа сервера авторизации";

export const AUTH_NETWORK_ERROR_MESSAGE =
  "Не удалось связаться с сервером. Попробуйте ещё раз.";

export const AUTH_STATUS_ERROR_MESSAGE =
  "Не удалось проверить статус авторизации. Попробуйте ещё раз.";

export class InvalidAuthResponseError extends Error {
  constructor(message: string = INVALID_AUTH_RESPONSE_MESSAGE) {
    super(message);
    this.name = "InvalidAuthResponseError";
  }
}

export const AuthStatusSchema = z.object({
  enabled: z.boolean(),
  authenticated: z.boolean(),
}) satisfies z.ZodType<AuthStatusDto>;

export const AuthActionSchema = z.object({
  status: z.literal("ok"),
}) satisfies z.ZodType<AuthActionDto>;

function parseAuthResponse<T>(schema: z.ZodType<T>, raw: unknown): T {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new InvalidAuthResponseError(INVALID_AUTH_RESPONSE_MESSAGE);
  }
  return parsed.data;
}

export function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

export function resolveAuthErrorMessage(
  error: unknown,
  fallback: string = AUTH_NETWORK_ERROR_MESSAGE,
): string {
  if (error instanceof ApiClientError) {
    return error.detail;
  }
  if (error instanceof InvalidAuthResponseError) {
    return error.message;
  }
  return fallback;
}

export async function fetchAuthStatus(
  signal?: AbortSignal,
): Promise<AuthStatusDto> {
  const raw = await apiFetch<unknown>("/auth/status", {
    signal,
    skipAuthRefresh: true,
    notify: false,
  });
  return parseAuthResponse(AuthStatusSchema, raw);
}

export async function loginTeacher(password: string): Promise<AuthActionDto> {
  const payload: TeacherLoginRequestDto = { password };
  const raw = await apiFetch<unknown>("/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
    skipAuthRefresh: true,
    notify: false,
  });
  return parseAuthResponse(AuthActionSchema, raw);
}

export function refreshTeacherSession(): Promise<boolean> {
  return attemptAuthRefresh();
}

export async function logoutTeacher(): Promise<AuthActionDto> {
  const raw = await apiFetch<unknown>("/auth/logout", {
    method: "POST",
    skipAuthRefresh: true,
    notify: false,
  });
  return parseAuthResponse(AuthActionSchema, raw);
}
