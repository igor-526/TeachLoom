"use client";

import { useCallback, useState } from "react";
import type {
  CalendarTemplateApplyRequestDto,
  CalendarTemplateApplyResponseDto,
} from "@/types/api/calendarTemplates";
import { applyCalendarTemplate } from "../services/calendarTemplates";

export type UseTemplateApplyResult = {
  open: boolean;
  show: () => void;
  close: () => void;
  /** Запрос уходит только по кнопке «Применить» окна. */
  apply: (payload: CalendarTemplateApplyRequestDto) => Promise<CalendarTemplateApplyResponseDto>;
};

export function useTemplateApply(templateId: string | null): UseTemplateApplyResult {
  const [open, setOpen] = useState(false);

  const show = useCallback(() => {
    setOpen(true);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
  }, []);

  const apply = useCallback(
    async (payload: CalendarTemplateApplyRequestDto) => {
      if (templateId === null) {
        throw new Error("Шаблон не выбран");
      }
      return applyCalendarTemplate(templateId, payload);
    },
    [templateId],
  );

  return { open, show, close, apply };
}
