/** Шаблон расписания: общий для всех воркспейсов, основного шаблона нет. */
export type CalendarTemplateCardDto = {
  id: string;
  name: string;
  [key: string]: unknown;
};

/** Шаблон создаётся только пустым: `weeks_count` пустых недель (1..52). */
export type CalendarTemplateCreateRequestDto = {
  name: string;
  weeks_count: number;
};

export type CalendarTemplateRenameRequestDto = {
  name: string;
};

export type CalendarTemplateDeleteResponseDto = {
  status: "ok";
};

/**
 * `start_week` — понедельник `YYYY-MM-DD`, `timezone` — IANA-имя пояса браузера:
 * границы недель и время занятий backend считает в этом поясе.
 */
export type CalendarTemplateApplyRequestDto = {
  workspace_id: string;
  start_week: string;
  weeks_count: number;
  timezone: string;
};

export type CalendarTemplateApplyResponseDto = {
  created_events: number;
  skipped_weeks: number;
};
