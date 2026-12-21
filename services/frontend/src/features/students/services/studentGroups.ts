import { z } from "zod";
import { apiFetch } from "@/api";
import type {
  StudentGroupCardDto,
  StudentGroupDeleteResponseDto,
  StudentGroupDetailDto,
  StudentGroupWriteRequestDto,
} from "@/types/api/studentGroups";
import type { StudentCardDto } from "@/types/api/students";
import type {
  StudentGroupFormErrors,
  StudentGroupFormValues,
} from "@/types/ui/studentsTable";
import { StatusOkSchema, matchesStudentSearch, parseOrThrow } from "./students";

export const STUDENT_GROUP_NAME_MAX_LENGTH = 100;
export const STUDENT_GROUP_COMMENT_MAX_LENGTH = 1000;

export const StudentGroupCardSchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  comment: z.string(),
}) satisfies z.ZodType<StudentGroupCardDto>;

export const StudentGroupDetailSchema = z.looseObject({
  ...StudentGroupCardSchema.shape,
  student_ids: z.array(z.string()),
}) satisfies z.ZodType<StudentGroupDetailDto>;

const StudentGroupsListSchema = z.array(StudentGroupCardSchema) satisfies z.ZodType<
  StudentGroupCardDto[]
>;

export const StudentGroupFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Введите наименование группы")
    .max(
      STUDENT_GROUP_NAME_MAX_LENGTH,
      `Наименование — не более ${STUDENT_GROUP_NAME_MAX_LENGTH} символов`,
    ),
  comment: z
    .string()
    .trim()
    .max(
      STUDENT_GROUP_COMMENT_MAX_LENGTH,
      `Комментарий — не более ${STUDENT_GROUP_COMMENT_MAX_LENGTH} символов`,
    ),
}) satisfies z.ZodType<StudentGroupFormValues>;

export type StudentGroupFormValidation =
  | { ok: true; values: StudentGroupFormValues }
  | { ok: false; errors: StudentGroupFormErrors };

export function validateStudentGroupForm(
  values: StudentGroupFormValues,
): StudentGroupFormValidation {
  const parsed = StudentGroupFormSchema.safeParse(values);
  if (parsed.success) {
    return { ok: true, values: parsed.data };
  }
  const errors: StudentGroupFormErrors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0];
    if ((field === "name" || field === "comment") && !errors[field]) {
      errors[field] = issue.message;
    }
  }
  return { ok: false, errors };
}

export type GroupMembersSplit = {
  inGroup: StudentCardDto[];
  outGroup: StudentCardDto[];
  inCount: number;
  outCount: number;
};

/** Панели состава в порядке списка учеников; числа — полные, без учёта поиска. */
export function splitGroupMembers(
  students: StudentCardDto[],
  memberIds: ReadonlySet<string>,
  search: string,
): GroupMembersSplit {
  const inGroup = students.filter((student) => memberIds.has(student.id));
  const outGroup = students.filter((student) => !memberIds.has(student.id));
  return {
    inGroup: inGroup.filter((student) => matchesStudentSearch(student, search)),
    outGroup: outGroup.filter((student) => matchesStudentSearch(student, search)),
    inCount: inGroup.length,
    outCount: outGroup.length,
  };
}

export async function fetchStudentGroups(
  signal?: AbortSignal,
): Promise<StudentGroupCardDto[]> {
  const raw = await apiFetch<unknown>("/student-groups", { method: "GET", signal });
  return parseOrThrow(StudentGroupsListSchema, raw);
}

export async function fetchStudentGroup(
  groupId: string,
  signal?: AbortSignal,
): Promise<StudentGroupDetailDto> {
  const raw = await apiFetch<unknown>(
    `/student-groups/${encodeURIComponent(groupId)}`,
    { method: "GET", signal },
  );
  return parseOrThrow(StudentGroupDetailSchema, raw);
}

export async function createStudentGroup(
  payload: StudentGroupWriteRequestDto,
): Promise<StudentGroupDetailDto> {
  const raw = await apiFetch<unknown>("/student-groups", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return parseOrThrow(StudentGroupDetailSchema, raw);
}

export async function updateStudentGroup(
  groupId: string,
  payload: StudentGroupWriteRequestDto,
): Promise<StudentGroupDetailDto> {
  const raw = await apiFetch<unknown>(
    `/student-groups/${encodeURIComponent(groupId)}`,
    { method: "POST", body: JSON.stringify(payload) },
  );
  return parseOrThrow(StudentGroupDetailSchema, raw);
}

export async function deleteStudentGroup(
  groupId: string,
): Promise<StudentGroupDeleteResponseDto> {
  const raw = await apiFetch<unknown>(
    `/student-groups/${encodeURIComponent(groupId)}`,
    { method: "DELETE" },
  );
  return parseOrThrow(StatusOkSchema, raw);
}
