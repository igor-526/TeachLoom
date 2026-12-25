/** Время — ISO 8601 в UTC с `Z`; ровно одно из `student_id`/`group_id` заполнено. */
export type CalendarEventCardDto = {
  id: string;
  workspace_id: string;
  status_id: string | null;
  comment: string | null;
  student_id: string | null;
  group_id: string | null;
  starts_at: string;
  ends_at: string;
  [key: string]: unknown;
};

/** Время — ISO 8601 с часовым поясом: наивное время backend отклоняет. */
export type CalendarEventCreateRequestDto = {
  status_id?: string | null;
  comment?: string | null;
  student_id: string | null;
  group_id: string | null;
  starts_at: string;
  ends_at: string;
};

export type CalendarEventTimeRequestDto = {
  starts_at: string;
  ends_at: string;
};

export type CalendarEventDeleteResponseDto = {
  status: "ok";
};

export type CalendarEventDetailsRequestDto = {
  status_id: string | null;
  comment: string | null;
};
