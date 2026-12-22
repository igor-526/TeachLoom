import type { CalendarTemplateCardDto } from "../api/calendarTemplates";

/** Состояние адреса `/schedule/templates?workspace=&week=&template=&templateWeek=`. */
export type ScheduleTemplatesUrlState = {
  /** Исходный воркспейс расписания как есть; `null` — параметра нет. */
  workspaceId: string | null;
  /** Исходный `week` как есть; `null` — параметра нет. */
  weekParam: string | null;
  /** Понедельник исходной недели (без параметра — текущая неделя). */
  monday: Date;
  /** UUID шаблона из адреса; `null` — параметра нет. */
  templateId: string | null;
  /** Номер недели цикла из адреса; `null` — нет или не целое положительное число. */
  templateWeek: number | null;
};

export type TemplateFormValues = {
  name: string;
  /** Только при создании. */
  weeksCount: number | null;
};

export type TemplateFormErrors = Partial<Record<"name" | "weeksCount", string>>;

export type TemplateModalState =
  | { mode: "create" }
  | { mode: "edit"; template: CalendarTemplateCardDto };

export type TemplateApplyFormValues = {
  workspaceId: string | null;
  monday: Date;
  weeksCount: number | null;
};

export type TemplateApplyFormErrors = Partial<Record<"workspaceId" | "weeksCount", string>>;
