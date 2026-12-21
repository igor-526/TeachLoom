import { z } from "zod";
import { ApiClientError, apiFetch } from "@/api";
import type {
  FolderActionsRequestDto,
  FolderActionsResponseDto,
  FolderCardDto,
  FolderCreateRequestDto,
  FolderDetailDto,
  FoldersQueryDto,
  FolderUpdateRequestDto,
} from "@/types/api/folders";
import type {
  FolderFormErrors,
  FolderFormValues,
} from "@/types/ui/projectsTable";
import { parseOrThrow } from "./projects";

export const FOLDER_NAME_MAX_LENGTH = 100;
export const FOLDER_DESCRIPTION_MAX_LENGTH = 500;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const FolderCardSchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  parent_id: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
}) satisfies z.ZodType<FolderCardDto>;

export const FolderDetailSchema = z.looseObject({
  ...FolderCardSchema.shape,
  path: z.array(FolderCardSchema),
}) satisfies z.ZodType<FolderDetailDto>;

const FoldersListSchema = z.array(FolderCardSchema) satisfies z.ZodType<
  FolderCardDto[]
>;

export const FolderActionsResponseSchema = z.object({
  status: z.literal("ok"),
}) satisfies z.ZodType<FolderActionsResponseDto>;

export const FolderFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Введите наименование папки")
    .max(
      FOLDER_NAME_MAX_LENGTH,
      `Наименование — не более ${FOLDER_NAME_MAX_LENGTH} символов`,
    ),
  description: z
    .string()
    .trim()
    .max(
      FOLDER_DESCRIPTION_MAX_LENGTH,
      `Описание — не более ${FOLDER_DESCRIPTION_MAX_LENGTH} символов`,
    ),
}) satisfies z.ZodType<FolderFormValues>;

export type FolderFormValidation =
  | { ok: true; values: FolderFormValues }
  | { ok: false; errors: FolderFormErrors };

export function validateFolderForm(
  values: FolderFormValues,
): FolderFormValidation {
  const parsed = FolderFormSchema.safeParse(values);
  if (parsed.success) {
    return { ok: true, values: parsed.data };
  }
  const errors: FolderFormErrors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0];
    if ((field === "name" || field === "description") && !errors[field]) {
      errors[field] = issue.message;
    }
  }
  return { ok: false, errors };
}

export function isFolderId(value: string): boolean {
  return UUID_PATTERN.test(value);
}

export function isNotFoundError(error: unknown): boolean {
  return error instanceof ApiClientError && error.status === 404;
}

export function buildFoldersQueryString(query?: FoldersQueryDto): string {
  if (!query) {
    return "";
  }
  const params = new URLSearchParams();
  if (query.parentId) {
    params.set("parent_id", query.parentId);
  }
  if (query.name !== undefined && query.name.trim().length > 0) {
    params.set("name", query.name);
  }
  if (query.description !== undefined && query.description.trim().length > 0) {
    params.set("description", query.description);
  }
  if (query.sortBy) {
    params.set("sort_by", query.sortBy);
    if (query.sortDir) {
      params.set("sort_dir", query.sortDir);
    }
  }
  return params.toString();
}

export async function fetchFolders(
  query?: FoldersQueryDto,
  signal?: AbortSignal,
): Promise<FolderCardDto[]> {
  const qs = buildFoldersQueryString(query);
  const path = qs ? `/folders?${qs}` : "/folders";
  const raw = await apiFetch<unknown>(path, { signal });
  return parseOrThrow(FoldersListSchema, raw);
}

export async function fetchFolder(
  folderId: string,
  signal?: AbortSignal,
): Promise<FolderDetailDto> {
  const raw = await apiFetch<unknown>(
    `/folders/${encodeURIComponent(folderId)}`,
    { signal },
  );
  return parseOrThrow(FolderDetailSchema, raw);
}

export async function createFolder(
  payload: FolderCreateRequestDto,
): Promise<FolderCardDto> {
  const raw = await apiFetch<unknown>("/folders", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return parseOrThrow(FolderCardSchema, raw);
}

export async function updateFolder(
  folderId: string,
  payload: FolderUpdateRequestDto,
): Promise<FolderCardDto> {
  const raw = await apiFetch<unknown>(
    `/folders/${encodeURIComponent(folderId)}`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return parseOrThrow(FolderCardSchema, raw);
}

export async function applyFolderActions(
  payload: FolderActionsRequestDto,
): Promise<FolderActionsResponseDto> {
  const raw = await apiFetch<unknown>("/folders/actions", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return parseOrThrow(FolderActionsResponseSchema, raw);
}
