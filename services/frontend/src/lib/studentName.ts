import type { StudentCardDto } from "@/types/api/students";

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
