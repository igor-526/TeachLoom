import type { ScheduleWeekRange, TimeAxisBounds } from "@/types/ui/schedule";

/** Рабочий день, который ось времени показывает всегда (design D10), в минутах суток. */
export const AXIS_DEFAULT_START_MINUTES = 9 * 60;
export const AXIS_DEFAULT_END_MINUTES = 18 * 60;

const MINUTES_PER_DAY = 24 * 60;
const WEEKDAY_SHORT = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
const WEEK_PARAM_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Полночь дня через `days` суток: через конструктор, а не `+ 24 ч`, из-за перехода на летнее время. */
export function addLocalDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Понедельник недели (ISO), 00:00 в поясе браузера. */
export function getWeekMonday(date: Date): Date {
  const offset = (date.getDay() + 6) % 7;
  return addLocalDays(date, -offset);
}

export function shiftWeek(monday: Date, weeks: number): Date {
  return addLocalDays(monday, weeks * 7);
}

export function formatWeekParam(monday: Date): string {
  return `${monday.getFullYear()}-${pad2(monday.getMonth() + 1)}-${pad2(monday.getDate())}`;
}

/** `?week=YYYY-MM-DD` → понедельник этой недели; пусто или мусор — текущая неделя. */
export function parseWeekParam(raw: string | null, now: Date = new Date()): Date {
  const match = raw ? WEEK_PARAM_PATTERN.exec(raw) : null;
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    const date = new Date(year, month, day);
    if (
      date.getFullYear() === year &&
      date.getMonth() === month &&
      date.getDate() === day
    ) {
      return getWeekMonday(date);
    }
  }
  return getWeekMonday(now);
}

/** Интервал задаётся двумя полуночами: неделя перехода на летнее время длится 167 или 169 часов. */
export function getWeekRange(monday: Date): ScheduleWeekRange {
  return { start: startOfLocalDay(monday), end: addLocalDays(monday, 7) };
}

export function formatShortDate(date: Date): string {
  return `${pad2(date.getDate())}.${pad2(date.getMonth() + 1)}`;
}

export function formatFullDate(date: Date): string {
  return `${formatShortDate(date)}.${date.getFullYear()}`;
}

/** «21.12–27.12.2026»; на стыке лет — «28.12.2026–03.01.2027». */
export function formatWeekLabel(monday: Date): string {
  const sunday = addLocalDays(monday, 6);
  const start =
    monday.getFullYear() === sunday.getFullYear()
      ? formatShortDate(monday)
      : formatFullDate(monday);
  return `${start}–${formatFullDate(sunday)}`;
}

/** Заголовок колонки дня: «Пн 21.12». */
export function formatDayHeader(date: Date): string {
  return `${formatWeekdayShort(date)} ${formatShortDate(date)}`;
}

/** Краткий день недели: «Пн» … «Вс». */
export function formatWeekdayShort(date: Date): string {
  return WEEKDAY_SHORT[date.getDay()];
}

export function formatTime(date: Date): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/** «10:00–11:00». */
export function formatTimeRange(start: Date, end: Date): string {
  return `${formatTime(start)}–${formatTime(end)}`;
}

/** Начало и окончание в одном локальном дне; окончание ровно в следующую полночь допустимо. */
export function isWithinOneLocalDay(start: Date, end: Date): boolean {
  return end > start && end <= addLocalDays(start, 1);
}

function minutesOfDay(date: Date): number {
  return (
    date.getHours() * 60 +
    date.getMinutes() +
    date.getSeconds() / 60 +
    date.getMilliseconds() / 60_000
  );
}

function formatAxisTime(minutes: number): string {
  return `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}:00`;
}

/**
 * Ось времени недели (design D10): всегда 09:00–18:00, расширяется до целых часов
 * по отрезкам занятий внутри недели, поделённым по локальным полуночам.
 */
export function computeTimeAxisBounds(
  events: ReadonlyArray<{ start: Date; end: Date }>,
  week: ScheduleWeekRange,
): TimeAxisBounds {
  let minStart = Number.POSITIVE_INFINITY;
  let maxEnd = Number.NEGATIVE_INFINITY;

  for (const event of events) {
    const from = Math.max(event.start.getTime(), week.start.getTime());
    const to = Math.min(event.end.getTime(), week.end.getTime());
    let cursor = new Date(from);
    while (cursor.getTime() < to) {
      const nextMidnight = addLocalDays(cursor, 1);
      const segmentEnd = new Date(Math.min(to, nextMidnight.getTime()));
      const startMinutes = minutesOfDay(cursor);
      const endMinutes =
        segmentEnd.getTime() === nextMidnight.getTime()
          ? MINUTES_PER_DAY
          : minutesOfDay(segmentEnd);
      if (endMinutes > startMinutes) {
        minStart = Math.min(minStart, startMinutes);
        maxEnd = Math.max(maxEnd, endMinutes);
      }
      cursor = segmentEnd;
    }
  }

  const start = Number.isFinite(minStart)
    ? Math.min(AXIS_DEFAULT_START_MINUTES, Math.floor(minStart / 60) * 60)
    : AXIS_DEFAULT_START_MINUTES;
  const end = Number.isFinite(maxEnd)
    ? Math.max(AXIS_DEFAULT_END_MINUTES, Math.ceil(maxEnd / 60) * 60)
    : AXIS_DEFAULT_END_MINUTES;
  return { slotMinTime: formatAxisTime(start), slotMaxTime: formatAxisTime(end) };
}
