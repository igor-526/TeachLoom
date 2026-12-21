import { z } from "zod";
import { ApiClientError, apiFetch } from "@/api";
import { notifyApiError } from "@/lib/notifications";
import type {
  StudentCardDto,
  StudentDeleteResponseDto,
  StudentDetailDto,
  StudentTreeSectionDto,
  StudentWriteRequestDto,
} from "@/types/api/students";
import type {
  StudentFormErrors,
  StudentFormValues,
  StudentsTableRow,
} from "@/types/ui/studentsTable";

export const STUDENT_NAME_MAX_LENGTH = 100;
export const STUDENT_COMMENT_MAX_LENGTH = 1000;
export const STUDENTS_SEARCH_MAX_LENGTH = 200;

export const INVALID_RESPONSE_MESSAGE = "Некорректный формат данных от сервера";
export const NETWORK_ERROR_MESSAGE =
  "Не удалось загрузить данные. Попробуйте ещё раз.";

export class InvalidResponseError extends Error {
  constructor(message: string = INVALID_RESPONSE_MESSAGE) {
    super(message);
    this.name = "InvalidResponseError";
  }
}

export const StudentCardSchema = z.looseObject({
  id: z.string(),
  last_name: z.string(),
  first_name: z.string(),
  middle_name: z.string(),
  comment: z.string(),
}) satisfies z.ZodType<StudentCardDto>;

export const StudentDetailSchema = z.looseObject({
  ...StudentCardSchema.shape,
  group_ids: z.array(z.string()),
}) satisfies z.ZodType<StudentDetailDto>;

export const StudentTreeSectionSchema = z.looseObject({
  group_id: z.string().nullable(),
  name: z.string(),
  students: z.array(StudentCardSchema),
}) satisfies z.ZodType<StudentTreeSectionDto>;

const StudentsListSchema = z.array(StudentCardSchema) satisfies z.ZodType<
  StudentCardDto[]
>;

const StudentsTreeSchema = z.array(StudentTreeSectionSchema) satisfies z.ZodType<
  StudentTreeSectionDto[]
>;

export const StatusOkSchema = z.object({
  status: z.literal("ok"),
}) satisfies z.ZodType<StudentDeleteResponseDto>;

export const StudentFormSchema = z.object({
  last_name: z
    .string()
    .trim()
    .max(
      STUDENT_NAME_MAX_LENGTH,
      `Фамилия — не более ${STUDENT_NAME_MAX_LENGTH} символов`,
    ),
  first_name: z
    .string()
    .trim()
    .min(1, "Введите имя")
    .max(STUDENT_NAME_MAX_LENGTH, `Имя — не более ${STUDENT_NAME_MAX_LENGTH} символов`),
  middle_name: z
    .string()
    .trim()
    .max(
      STUDENT_NAME_MAX_LENGTH,
      `Отчество — не более ${STUDENT_NAME_MAX_LENGTH} символов`,
    ),
  comment: z
    .string()
    .trim()
    .max(
      STUDENT_COMMENT_MAX_LENGTH,
      `Комментарий — не более ${STUDENT_COMMENT_MAX_LENGTH} символов`,
    ),
  group_ids: z.array(z.string()),
}) satisfies z.ZodType<StudentFormValues>;

export type StudentFormValidation =
  | { ok: true; values: StudentFormValues }
  | { ok: false; errors: StudentFormErrors };

const STUDENT_FORM_FIELDS = new Set<keyof StudentFormErrors>([
  "last_name",
  "first_name",
  "middle_name",
  "comment",
]);

export function validateStudentForm(
  values: StudentFormValues,
): StudentFormValidation {
  const parsed = StudentFormSchema.safeParse(values);
  if (parsed.success) {
    return { ok: true, values: parsed.data };
  }
  const errors: StudentFormErrors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0] as keyof StudentFormErrors;
    if (STUDENT_FORM_FIELDS.has(field) && !errors[field]) {
      errors[field] = issue.message;
    }
  }
  return { ok: false, errors };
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

export function resolveStudentsErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    return error.detail;
  }
  if (error instanceof InvalidResponseError) {
    return error.message;
  }
  notifyApiError(500, NETWORK_ERROR_MESSAGE);
  return NETWORK_ERROR_MESSAGE;
}

/** «Фамилия Имя О.»; пустые фамилия и отчество пропускаются: «Имя О.», «Имя». */
export function formatStudentName(
  student: Pick<StudentCardDto, "last_name" | "first_name" | "middle_name">,
): string {
  const base = [student.last_name.trim(), student.first_name.trim()]
    .filter(Boolean)
    .join(" ");
  const initial = student.middle_name.trim().charAt(0);
  return initial ? `${base} ${initial}.` : base;
}

/** То же правило, что у backend (design D6): без учёта регистра, «ё» = «е». */
export function foldStudentText(value: string): string {
  return value.toLocaleLowerCase("ru").replaceAll("ё", "е");
}

/** Каждое слово запроса — подстрока фамилии, имени или отчества; пустой запрос подходит всем. */
export function matchesStudentSearch(
  student: Pick<StudentCardDto, "last_name" | "first_name" | "middle_name">,
  search: string,
): boolean {
  const terms = foldStudentText(search).split(/\s+/).filter(Boolean);
  const fields = [student.last_name, student.first_name, student.middle_name].map(
    foldStudentText,
  );
  return terms.every((term) => fields.some((field) => field.includes(term)));
}

export function sectionKey(groupId: string | null): string {
  return groupId ?? "ungrouped";
}

/** Плоские строки дерева в порядке ответа backend: строка группы, затем её ученики. */
export function buildStudentsTreeRows(
  sections: StudentTreeSectionDto[],
): StudentsTableRow[] {
  return sections.flatMap((section): StudentsTableRow[] => {
    const key = sectionKey(section.group_id);
    return [
      {
        kind: "group",
        key: `group:${key}`,
        groupId: section.group_id,
        name: section.name,
        count: section.students.length,
      },
      ...section.students.map(
        (student): StudentsTableRow => ({
          kind: "student",
          key: `${key}:${student.id}`,
          groupId: section.group_id,
          student,
        }),
      ),
    ];
  });
}

export async function fetchStudentsTree(
  search: string,
  signal?: AbortSignal,
): Promise<StudentTreeSectionDto[]> {
  const params = new URLSearchParams();
  if (search.trim()) {
    params.set("search", search.trim());
  }
  const qs = params.toString();
  const raw = await apiFetch<unknown>(qs ? `/students/tree?${qs}` : "/students/tree", {
    method: "GET",
    signal,
  });
  return parseOrThrow(StudentsTreeSchema, raw);
}

export async function fetchStudents(signal?: AbortSignal): Promise<StudentCardDto[]> {
  const raw = await apiFetch<unknown>("/students", { method: "GET", signal });
  return parseOrThrow(StudentsListSchema, raw);
}

export async function fetchStudent(
  studentId: string,
  signal?: AbortSignal,
): Promise<StudentDetailDto> {
  const raw = await apiFetch<unknown>(`/students/${encodeURIComponent(studentId)}`, {
    method: "GET",
    signal,
  });
  return parseOrThrow(StudentDetailSchema, raw);
}

export async function createStudent(
  payload: StudentWriteRequestDto,
): Promise<StudentDetailDto> {
  const raw = await apiFetch<unknown>("/students", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return parseOrThrow(StudentDetailSchema, raw);
}

export async function updateStudent(
  studentId: string,
  payload: StudentWriteRequestDto,
): Promise<StudentDetailDto> {
  const raw = await apiFetch<unknown>(`/students/${encodeURIComponent(studentId)}`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return parseOrThrow(StudentDetailSchema, raw);
}

export async function deleteStudent(studentId: string): Promise<StudentDeleteResponseDto> {
  const raw = await apiFetch<unknown>(`/students/${encodeURIComponent(studentId)}`, {
    method: "DELETE",
  });
  return parseOrThrow(StatusOkSchema, raw);
}
