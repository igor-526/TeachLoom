"use client";

import { useCallback } from "react";
import type { EventTimeChange } from "@/types/ui/schedule";
import {
  buildEventTimePayload,
  changeCalendarEventTime,
  deleteCalendarEvent,
} from "../services/calendarEvents";
import { isNotFoundError, resolveScheduleErrorMessage } from "../services/calendarWorkspaces";

export type UseEventInteractionsResult = {
  /** Перенос или изменение границ; при ошибке занятие возвращается на место. */
  changeTime: (change: EventTimeChange) => Promise<void>;
  /** Удаление после подтверждения; `404` — занятие уже удалено, неделя перезапрашивается. */
  removeEvent: (eventId: string) => Promise<void>;
};

/** `reloadWeek` перезапрашивает занятия недели: так пересчитывается и ось времени. */
export function useEventInteractions(reloadWeek: () => void): UseEventInteractionsResult {
  const changeTime = useCallback(
    async ({ eventId, start, end, revert }: EventTimeChange) => {
      const payload = buildEventTimePayload(start, end);
      if (payload === null) {
        revert();
        return;
      }
      try {
        await changeCalendarEventTime(eventId, payload);
      } catch (err: unknown) {
        revert();
        resolveScheduleErrorMessage(err);
      }
      reloadWeek();
    },
    [reloadWeek],
  );

  const removeEvent = useCallback(
    async (eventId: string) => {
      try {
        await deleteCalendarEvent(eventId);
      } catch (err: unknown) {
        resolveScheduleErrorMessage(err);
        if (!isNotFoundError(err)) {
          return;
        }
      }
      reloadWeek();
    },
    [reloadWeek],
  );

  return { changeTime, removeEvent };
}
