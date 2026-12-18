import { z } from "zod";
import { ApiClientError, apiFetch } from "@/api";
import { notifyApiError } from "@/lib/notifications";
import type {
  ProjectCardDto,
  ProjectChangeDto,
  ProjectDetailDto,
} from "@/types/api/projects";

export const INVALID_RESPONSE_MESSAGE =
  "Некорректный формат данных от сервера";

export const NETWORK_ERROR_MESSAGE =
  "Не удалось загрузить данные. Попробуйте ещё раз.";

export class InvalidResponseError extends Error {
  constructor(message: string = INVALID_RESPONSE_MESSAGE) {
    super(message);
    this.name = "InvalidResponseError";
  }
}

export const ProjectChangeSchema = z.looseObject({
  dt: z.string(),
  description: z.string(),
}) satisfies z.ZodType<ProjectChangeDto>;

export const ProjectCardSchema = z.looseObject({
  project_name: z.string(),
  presentation_url: z.string(),
  name: z.string(),
  description: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
}) satisfies z.ZodType<ProjectCardDto>;

export const ProjectDetailSchema = z.looseObject({
  ...ProjectCardSchema.shape,
  changes: z.array(ProjectChangeSchema),
}) satisfies z.ZodType<ProjectDetailDto>;

const ProjectsListSchema = z.array(ProjectCardSchema) satisfies z.ZodType<
  ProjectCardDto[]
>;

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

export function resolveProjectsErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    return error.detail;
  }
  if (error instanceof InvalidResponseError) {
    return error.message;
  }
  notifyApiError(500, NETWORK_ERROR_MESSAGE);
  return NETWORK_ERROR_MESSAGE;
}

export async function fetchProjects(
  signal?: AbortSignal,
): Promise<ProjectCardDto[]> {
  const raw = await apiFetch<unknown>("/projects", { signal });
  return parseOrThrow(ProjectsListSchema, raw);
}

export async function fetchProjectDetail(
  projectName: string,
  signal?: AbortSignal,
): Promise<ProjectDetailDto> {
  const raw = await apiFetch<unknown>(
    `/projects/${encodeURIComponent(projectName)}`,
    { signal },
  );
  return parseOrThrow(ProjectDetailSchema, raw);
}
