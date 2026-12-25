import { z } from "zod";
import { apiFetch } from "@/api";
import { statusSwatch } from "@/features/settings/services/calendarStatuses";
import type { CalendarStatusSettingsDto } from "@/types/api/calendarStatuses";
import { formatStudentName } from "@/lib/studentName";
import type { CalendarEventCardDto } from "@/types/api/calendarEvents";
import type { StudentGroupCardDto } from "@/types/api/studentGroups";
import type { StudentCardDto } from "@/types/api/students";
import type { WeekCalendarEvent } from "@/types/ui/schedule";
import { parseOrThrow } from "./calendarWorkspaces";

export const DELETED_STUDENT_LABEL = "Ученик удалён";
export const DELETED_GROUP_LABEL = "Группа удалена";

const ScheduleStudentSchema = z.looseObject({
  id: z.string(),
  last_name: z.string(),
  first_name: z.string(),
  middle_name: z.string(),
  comment: z.string(),
}) satisfies z.ZodType<StudentCardDto>;

const ScheduleGroupSchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  comment: z.string(),
}) satisfies z.ZodType<StudentGroupCardDto>;

const ScheduleStudentsSchema = z.array(ScheduleStudentSchema) satisfies z.ZodType<
  StudentCardDto[]
>;

const ScheduleGroupsSchema = z.array(ScheduleGroupSchema) satisfies z.ZodType<
  StudentGroupCardDto[]
>;

export type ScheduleParticipants = {
  students: StudentCardDto[];
  groups: StudentGroupCardDto[];
};

/** Активные ученики и группы: подписи занятий и списки окна создания. */
export async function fetchScheduleParticipants(
  signal?: AbortSignal,
): Promise<ScheduleParticipants> {
  const [rawStudents, rawGroups] = await Promise.all([
    apiFetch<unknown>("/students", { method: "GET", signal }),
    apiFetch<unknown>("/student-groups", { method: "GET", signal }),
  ]);
  return {
    students: parseOrThrow(ScheduleStudentsSchema, rawStudents),
    groups: parseOrThrow(ScheduleGroupsSchema, rawGroups),
  };
}

/** Подпись занятия: ФИО ученика или наименование группы; нет в активных — «удалён(а)». */
export function formatEventParticipant(
  event: Pick<CalendarEventCardDto, "student_id" | "group_id">,
  participants: ScheduleParticipants,
): string {
  if (event.student_id !== null) {
    const student = participants.students.find((item) => item.id === event.student_id);
    return student ? formatStudentName(student) : DELETED_STUDENT_LABEL;
  }
  const group = participants.groups.find((item) => item.id === event.group_id);
  return group ? group.name : DELETED_GROUP_LABEL;
}

export function buildWeekCalendarEvents(
  events: CalendarEventCardDto[],
  participants: ScheduleParticipants,
  settings: CalendarStatusSettingsDto | null,
): WeekCalendarEvent[] {
  if (!settings) return [];
  const statuses = new Map(settings.statuses.map((item) => [item.id, item]));
  return events.map((event) => {
    const status = event.status_id && statuses.get(event.status_id);
    const swatch = status ? statusSwatch(settings, status) : settings.no_status_color;
    return {
      id: event.id,
      title: formatEventParticipant(event, participants),
      comment: event.comment,
      start: new Date(event.starts_at),
      end: new Date(event.ends_at),
      status: {
        name: status ? status.name : null,
        color: swatch.color,
        contrastColor: swatch.contrast_color,
      },
    };
  });
}
