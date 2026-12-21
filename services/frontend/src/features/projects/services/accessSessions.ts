import dayjs from "dayjs";
import { z } from "zod";
import { apiFetch } from "@/api";
import { formatDateTime } from "@/lib/date";
import type {
  AccessSessionDto,
  AccessSessionsPeriod,
  ProjectAccessSessionsDto,
} from "@/types/api/accessSession";
import { parseOrThrow } from "./projects";

const STATISTICS_DEFAULT_DAYS = 7;
// Сессия из одного пинга длится 0 с; без минимальной ширины её полоса не видна на шкале периода.
const MIN_BAR_SHARE = 0.01;

const AccessSessionSchema = z.object({
  id: z.string(),
  started_at: z.string(),
  last_seen_at: z.string(),
  duration_seconds: z.number(),
  first_ip: z.string().nullable(),
  last_ip: z.string().nullable(),
  user_agent: z.string().nullable(),
  ping_count: z.number(),
}) satisfies z.ZodType<AccessSessionDto>;

const ProjectAccessSessionsListSchema = z.array(
  z.object({
    access_id: z.string(),
    access_name: z.string().nullable(),
    access_created_at: z.string(),
    sessions: z.array(AccessSessionSchema),
  }),
) satisfies z.ZodType<ProjectAccessSessionsDto[]>;

export type GanttBar = {
  key: string;
  rowKey: string;
  rowLabel: string;
  range: [number, number];
  session: AccessSessionDto;
};

export async function listAccessSessions(
  projectName: string,
  from: Date,
  to: Date,
  signal?: AbortSignal,
): Promise<ProjectAccessSessionsDto[]> {
  const query = new URLSearchParams({
    from: from.toISOString(),
    to: to.toISOString(),
  });
  const raw = await apiFetch<unknown>(
    `/projects/${encodeURIComponent(projectName)}/access-sessions?${query.toString()}`,
    { signal },
  );
  return parseOrThrow(ProjectAccessSessionsListSchema, raw);
}

/** Последние 7 календарных дней, включая текущий, в локальном поясе браузера. */
export function defaultStatisticsPeriod(now: Date = new Date()): AccessSessionsPeriod {
  const today = dayjs(now).startOf("day");
  return {
    from: today.subtract(STATISTICS_DEFAULT_DAYS - 1, "day").toDate(),
    to: today.add(1, "day").toDate(),
  };
}

/** Период по выбранным датам: с начала первого дня до начала дня после последнего. */
export function periodFromDates(start: Date, end: Date): AccessSessionsPeriod {
  return {
    from: dayjs(start).startOf("day").toDate(),
    to: dayjs(end).startOf("day").add(1, "day").toDate(),
  };
}

export function formatSessionDuration(seconds: number): string {
  if (seconds < 60) {
    return "меньше минуты";
  }
  const totalMinutes = Math.floor(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? `${hours} ч ${minutes} мин` : `${minutes} мин`;
}

export function accessRowLabel(row: ProjectAccessSessionsDto): string {
  const name = row.access_name?.trim();
  return name ? name : `Без названия (${formatDateTime(row.access_created_at)})`;
}

export function toGanttBars(
  rows: ProjectAccessSessionsDto[],
  period: AccessSessionsPeriod,
): GanttBar[] {
  const fromMs = period.from.getTime();
  const toMs = period.to.getTime();
  const minWidth = (toMs - fromMs) * MIN_BAR_SHARE;
  return rows.flatMap((row) => {
    const rowLabel = accessRowLabel(row);
    return row.sessions.map((session) => {
      // Полоса обрезается границами периода, подсказка показывает фактические времена сессии.
      const start = Math.max(new Date(session.started_at).getTime(), fromMs);
      const end = Math.min(
        Math.max(new Date(session.last_seen_at).getTime(), start + minWidth),
        toMs,
      );
      return {
        key: session.id,
        rowKey: row.access_id,
        rowLabel,
        range: [Math.min(start, end - minWidth), end] as [number, number],
        session,
      };
    });
  });
}
