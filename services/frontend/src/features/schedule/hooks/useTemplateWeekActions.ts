"use client";

import { useCallback, useState } from "react";
import type { CalendarTemplateWeekCardDto } from "@/types/api/calendarTemplateWeeks";
import {
  addTemplateWeek,
  clearTemplateWeek,
  deleteTemplateWeek,
  duplicateTemplateWeek,
  swapTemplateWeeks,
} from "../services/calendarTemplateWeeks";
import { isNotFoundError, resolveScheduleErrorMessage } from "../services/calendarWorkspaces";

type WeekActionsOptions = {
  /** Открыть неделю цикла по номеру после действия. */
  openWeek: (position: number) => void;
  reloadWeeks: () => void;
  reloadEvents: () => void;
};

export type UseTemplateWeekActionsResult = {
  /** Идёт запрос действия: кнопки недель недоступны. */
  busy: boolean;
  /** Новая пустая неделя в конце цикла, затем она открывается. */
  addWeek: () => Promise<void>;
  /** Копия сразу после оригинала, затем открывается копия. */
  duplicateWeek: (week: CalendarTemplateWeekCardDto) => Promise<void>;
  clearWeek: (week: CalendarTemplateWeekCardDto) => Promise<void>;
  /** После обмена открывается позиция, куда ушла текущая неделя. */
  swapWeeks: (
    week: CalendarTemplateWeekCardDto,
    other: CalendarTemplateWeekCardDto,
  ) => Promise<void>;
  /** После удаления открывается та же позиция или новая последняя. */
  deleteWeek: (week: CalendarTemplateWeekCardDto, weeksCount: number) => Promise<void>;
};

/** Пять действий с неделями цикла; ошибки показывает общий клиент, `404` перечитывает недели. */
export function useTemplateWeekActions(
  templateId: string | null,
  { openWeek, reloadWeeks, reloadEvents }: WeekActionsOptions,
): UseTemplateWeekActionsResult {
  const [busy, setBusy] = useState(false);

  const run = useCallback(
    async (action: () => Promise<number | null>, reload: () => void) => {
      setBusy(true);
      try {
        const position = await action();
        if (position !== null) {
          openWeek(position);
        }
        reload();
      } catch (err: unknown) {
        resolveScheduleErrorMessage(err);
        if (isNotFoundError(err)) {
          reloadWeeks();
        }
      } finally {
        setBusy(false);
      }
    },
    [openWeek, reloadWeeks],
  );

  const addWeek = useCallback(async () => {
    if (templateId === null) {
      return;
    }
    await run(async () => (await addTemplateWeek(templateId)).position, reloadWeeks);
  }, [reloadWeeks, run, templateId]);

  const duplicateWeek = useCallback(
    (week: CalendarTemplateWeekCardDto) =>
      run(async () => (await duplicateTemplateWeek(week.id)).position, reloadWeeks),
    [reloadWeeks, run],
  );

  const clearWeek = useCallback(
    (week: CalendarTemplateWeekCardDto) =>
      run(async () => {
        await clearTemplateWeek(week.id);
        return null;
      }, reloadEvents),
    [reloadEvents, run],
  );

  const swapWeeks = useCallback(
    (week: CalendarTemplateWeekCardDto, other: CalendarTemplateWeekCardDto) =>
      run(async () => {
        await swapTemplateWeeks(week.id, other.id);
        return other.position;
      }, reloadWeeks),
    [reloadWeeks, run],
  );

  const deleteWeek = useCallback(
    (week: CalendarTemplateWeekCardDto, weeksCount: number) =>
      run(async () => {
        await deleteTemplateWeek(week.id);
        return Math.min(week.position, weeksCount - 1);
      }, reloadWeeks),
    [reloadWeeks, run],
  );

  return { busy, addWeek, duplicateWeek, clearWeek, swapWeeks, deleteWeek };
}
