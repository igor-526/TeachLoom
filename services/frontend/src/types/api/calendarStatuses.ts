export type CalendarColorDto = {
  code: string;
  name: string;
  color: string;
  contrast_color: string;
};

export type CalendarStatusDto = {
  id: string;
  name: string;
  color: string;
};

export type CalendarStatusSettingsDto = {
  id: string;
  key: string;
  name: string | null;
  palette: CalendarColorDto[];
  no_status_color: CalendarColorDto;
  statuses: CalendarStatusDto[];
};

export type SaveCalendarStatusDto = {
  id?: string;
  name: string;
  color: string;
};

export type CalendarStatusOrderDto = {
  ids: string[];
};
