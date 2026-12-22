export type CalendarWorkspaceCardDto = {
  id: string;
  name: string;
  /** Основной воркспейс: его нельзя переименовать и удалить. */
  is_main: boolean;
  [key: string]: unknown;
};

export type CalendarWorkspaceWriteRequestDto = {
  name: string;
};

export type CalendarWorkspaceDeleteResponseDto = {
  status: "ok";
};
