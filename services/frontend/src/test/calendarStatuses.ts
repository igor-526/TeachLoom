import type { CalendarStatusSettingsDto } from "@/types/api/calendarStatuses";

export const settings: CalendarStatusSettingsDto = {
  id: "00000000-0000-4000-8000-000000000015",
  key: "calendar.event_statuses",
  name: null,
  palette: [
    { code: "blue", name: "Синий", color: "#1D4ED8", contrast_color: "#FFFFFF" },
    { code: "green", name: "Зелёный", color: "#15803D", contrast_color: "#FFFFFF" },
    { code: "red", name: "Красный", color: "#B91C1C", contrast_color: "#FFFFFF" },
    { code: "orange", name: "Оранжевый", color: "#C2410C", contrast_color: "#FFFFFF" },
  ],
  no_status_color: { code: "gray", name: "Серый", color: "#475569", contrast_color: "#FFFFFF" },
  statuses: [],
};

export const status = {
  id: "00000000-0000-4000-8000-000000000016",
  name: "Проведено",
  color: "green",
};
