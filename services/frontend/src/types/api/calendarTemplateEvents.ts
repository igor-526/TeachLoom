/**
 * Время занятия шаблона без календарных дат: `weekday` по ISO (1 — понедельник,
 * 7 — воскресенье), минуты от местной полуночи; `end_minute = 1440` — следующая полночь.
 */
export type CalendarTemplateEventTimeDto = {
  weekday: number;
  start_minute: number;
  end_minute: number;
};

/** Ровно одно из `student_id`/`group_id` заполнено. */
export type CalendarTemplateEventCardDto = CalendarTemplateEventTimeDto & {
  id: string;
  week_id: string;
  student_id: string | null;
  group_id: string | null;
  [key: string]: unknown;
};

export type CalendarTemplateEventCreateRequestDto = CalendarTemplateEventTimeDto & {
  student_id: string | null;
  group_id: string | null;
};

export type CalendarTemplateEventTimeRequestDto = CalendarTemplateEventTimeDto;

export type CalendarTemplateEventDeleteResponseDto = {
  status: "ok";
};
