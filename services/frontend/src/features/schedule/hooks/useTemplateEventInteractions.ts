"use client";

import { useCallback } from "react";
import type { EventTimeChange } from "@/types/ui/schedule";
import {
  buildTemplateEventTimePayload,
  changeTemplateEventTime,
  deleteTemplateEvent,
} from "../services/calendarTemplateEvents";
import { isNotFoundError, resolveScheduleErrorMessage } from "../services/calendarWorkspaces";

export type UseTemplateEventInteractionsResult = {
  /** Перенос или изменение границ; при ошибке занятие возвращается на место. */
  changeTime: (change: EventTimeChange) => Promise<void>;
  /** Удаление после подтверждения; `404` — занятие уже удалено, неделя перезапрашивается. */
  removeEvent: (eventId: string) => Promise<void>;
};

/** Как `useEventInteractions`, но в маршруты занятий шаблона с днём недели и минутами. */
export function useTemplateEventInteractions(
  reloadWeek: () => void,
): UseTemplateEventInteractionsResult {
  const changeTime = useCallback(
    async ({ eventId, start, end, revert }: EventTimeChange) => {
      const payload = buildTemplateEventTimePayload(start, end);
      if (payload === null) {
        revert();
        return;
      }
      try {
        await changeTemplateEventTime(eventId, payload);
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
        await deleteTemplateEvent(eventId);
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
