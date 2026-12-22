"use client";

import { useCallback, useEffect, useState } from "react";
import type { CalendarTemplateEventCardDto } from "@/types/api/calendarTemplateEvents";
import { isAbortError, resolveScheduleErrorMessage } from "../services/calendarWorkspaces";
import { fetchTemplateWeekEvents } from "../services/calendarTemplateEvents";

type LoadState = {
  dataKey: string | null;
  requestKey: string;
  items: CalendarTemplateEventCardDto[];
  error: string | null;
};

export type UseTemplateWeekEventsResult = {
  items: CalendarTemplateEventCardDto[];
  loading: boolean;
  error: string | null;
  reload: () => void;
};

/**
 * Занятия показанной недели цикла. При перезапросе того же объекта прежние данные
 * остаются на экране до ответа, чтобы сетка не мигала.
 */
export function useTemplateWeekEvents(weekId: string | null): UseTemplateWeekEventsResult {
  const [reloadToken, setReloadToken] = useState(0);
  const requestKey = `${weekId ?? ""}|${reloadToken}`;
  const [state, setState] = useState<LoadState>({
    dataKey: null,
    requestKey: "",
    items: [],
    error: null,
  });

  useEffect(() => {
    if (weekId === null) {
      return;
    }
    const controller = new AbortController();

    fetchTemplateWeekEvents(weekId, controller.signal)
      .then((items) => {
        if (controller.signal.aborted) {
          return;
        }
        setState({ dataKey: weekId, requestKey, items, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setState({
          dataKey: weekId,
          requestKey,
          items: [],
          error: resolveScheduleErrorMessage(err),
        });
      });

    return () => {
      controller.abort();
    };
  }, [weekId, requestKey]);

  const reload = useCallback(() => {
    setReloadToken((prev) => prev + 1);
  }, []);

  const loading = weekId === null || state.requestKey !== requestKey;

  return {
    items: weekId !== null && state.dataKey === weekId ? state.items : [],
    loading,
    error: loading ? null : state.error,
    reload,
  };
}
