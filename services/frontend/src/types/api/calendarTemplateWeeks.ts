/** Неделя цикла: `position` — номер `1..N` без пропусков. */
export type CalendarTemplateWeekCardDto = {
  id: string;
  template_id: string;
  position: number;
  [key: string]: unknown;
};

export type CalendarTemplateWeekSwapRequestDto = {
  other_week_id: string;
};

/** Ответ очистки, обмена и удаления недели: после них список недель перечитывается. */
export type CalendarTemplateWeekStatusResponseDto = {
  status: "ok";
};
