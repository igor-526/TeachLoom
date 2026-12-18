import { z } from "zod";
import { apiFetch } from "@/api";
import type {
  CreateProjectAccessRequestDto,
  ProjectAccessActionDto,
  ProjectAccessDto,
  TeacherEntryResponseDto,
} from "@/types/api/projectAccess";
import { parseOrThrow } from "./projects";

export const ProjectAccessSchema = z.object({
  id: z.string(),
  project_name: z.string(),
  name: z.string().nullable(),
  url: z.string(),
  created_at: z.string(),
  expires_at: z.string().nullable(),
}) satisfies z.ZodType<ProjectAccessDto>;

const ProjectAccessListSchema = z.array(ProjectAccessSchema) satisfies z.ZodType<
  ProjectAccessDto[]
>;

export const ProjectAccessActionSchema = z.object({
  status: z.literal("ok"),
}) satisfies z.ZodType<ProjectAccessActionDto>;

export const TeacherEntryResponseSchema = z.object({
  url: z.string(),
}) satisfies z.ZodType<TeacherEntryResponseDto>;

export async function listProjectAccesses(
  projectName: string,
  signal?: AbortSignal,
): Promise<ProjectAccessDto[]> {
  const raw = await apiFetch<unknown>(
    `/projects/${encodeURIComponent(projectName)}/accesses`,
    { signal },
  );
  return parseOrThrow(ProjectAccessListSchema, raw);
}

export async function createProjectAccess(
  projectName: string,
  payload: CreateProjectAccessRequestDto,
): Promise<ProjectAccessDto> {
  const raw = await apiFetch<unknown>(
    `/projects/${encodeURIComponent(projectName)}/accesses`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return parseOrThrow(ProjectAccessSchema, raw);
}

export async function deleteProjectAccess(
  accessId: string,
): Promise<ProjectAccessActionDto> {
  const raw = await apiFetch<unknown>(
    `/project-accesses/${encodeURIComponent(accessId)}`,
    { method: "DELETE" },
  );
  return parseOrThrow(ProjectAccessActionSchema, raw);
}

export async function createTeacherEntry(
  projectName: string,
): Promise<TeacherEntryResponseDto> {
  const raw = await apiFetch<unknown>(
    `/projects/${encodeURIComponent(projectName)}/teacher-entry`,
    { method: "POST" },
  );
  return parseOrThrow(TeacherEntryResponseSchema, raw);
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Переходим к fallback через скрытый textarea (например, вне secure context).
    }
  }

  if (typeof document === "undefined") {
    return false;
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  textarea.style.pointerEvents = "none";
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();

  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    document.body.removeChild(textarea);
  }
}
