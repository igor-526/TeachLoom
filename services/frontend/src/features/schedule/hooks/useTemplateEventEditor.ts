"use client";

import { useCallback, useState } from "react";
import type { CalendarTemplateEventCardDto } from "@/types/api/calendarTemplateEvents";
import type { CalendarEventFormValues } from "@/types/ui/schedule";
import {
  buildTemplateEventCreatePayload,
  createTemplateEvent,
} from "../services/calendarTemplateEvents";

export type UseTemplateEventEditorResult = {
  /** День опорной недели открытого окна создания; `null` — окно закрыто. */
  date: Date | null;
  open: (date: Date) => void;
  close: () => void;
  save: (values: CalendarEventFormValues, date: Date) => Promise<CalendarTemplateEventCardDto>;
};

export function useTemplateEventEditor(weekId: string | null): UseTemplateEventEditorResult {
  const [date, setDate] = useState<Date | null>(null);

  const open = useCallback((columnDate: Date) => {
    setDate(columnDate);
  }, []);

  const close = useCallback(() => {
    setDate(null);
  }, []);

  const save = useCallback(
    async (values: CalendarEventFormValues, columnDate: Date) => {
      if (weekId === null) {
        throw new Error("Неделя шаблона не выбрана");
      }
      return createTemplateEvent(weekId, buildTemplateEventCreatePayload(values, columnDate));
    },
    [weekId],
  );

  return { date, open, close, save };
}
