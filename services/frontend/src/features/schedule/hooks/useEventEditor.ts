"use client";

import { useCallback, useState } from "react";
import type {
  CalendarEventCardDto,
  CalendarEventCreateRequestDto,
} from "@/types/api/calendarEvents";
import { createCalendarEvent } from "../services/calendarEvents";

export type UseEventEditorResult = {
  /** Дата колонки открытого окна создания; `null` — окно закрыто. */
  date: Date | null;
  open: (date: Date) => void;
  close: () => void;
  save: (payload: CalendarEventCreateRequestDto) => Promise<CalendarEventCardDto>;
};

export function useEventEditor(workspaceId: string | null): UseEventEditorResult {
  const [date, setDate] = useState<Date | null>(null);

  const open = useCallback((columnDate: Date) => {
    setDate(columnDate);
  }, []);

  const close = useCallback(() => {
    setDate(null);
  }, []);

  const save = useCallback(
    async (payload: CalendarEventCreateRequestDto) => {
      if (workspaceId === null) {
        throw new Error("Воркспейс не выбран");
      }
      return createCalendarEvent(workspaceId, payload);
    },
    [workspaceId],
  );

  return { date, open, close, save };
}
