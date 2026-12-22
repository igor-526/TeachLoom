"use client";

import { useCallback, useState } from "react";
import type { CalendarTemplateCardDto } from "@/types/api/calendarTemplates";
import type { TemplateModalState } from "@/types/ui/scheduleTemplates";
import {
  createCalendarTemplate,
  deleteCalendarTemplate,
  renameCalendarTemplate,
  type TemplateWritePayload,
} from "../services/calendarTemplates";

export type UseTemplateEditorResult = {
  modal: TemplateModalState | null;
  openCreate: () => void;
  openEdit: (template: CalendarTemplateCardDto) => void;
  close: () => void;
  /** Создание (с числом недель) или переименование — по режиму открытого окна. */
  save: (payload: TemplateWritePayload) => Promise<CalendarTemplateCardDto>;
  remove: (templateId: string) => Promise<void>;
};

export function useTemplateEditor(): UseTemplateEditorResult {
  const [modal, setModal] = useState<TemplateModalState | null>(null);

  const openCreate = useCallback(() => {
    setModal({ mode: "create" });
  }, []);

  const openEdit = useCallback((template: CalendarTemplateCardDto) => {
    setModal({ mode: "edit", template });
  }, []);

  const close = useCallback(() => {
    setModal(null);
  }, []);

  const save = useCallback(
    (payload: TemplateWritePayload) =>
      modal?.mode === "edit"
        ? renameCalendarTemplate(modal.template.id, { name: payload.name })
        : createCalendarTemplate({
            name: payload.name,
            weeks_count: "weeks_count" in payload ? payload.weeks_count : 1,
          }),
    [modal],
  );

  const remove = useCallback(async (templateId: string) => {
    await deleteCalendarTemplate(templateId);
  }, []);

  return { modal, openCreate, openEdit, close, save, remove };
}
