"use client";

import { useCallback, useEffect, useState } from "react";
import type { CalendarEventCardDto } from "@/types/api/calendarEvents";
import type { ScheduleWeekRange } from "@/types/ui/schedule";
import { fetchWeekEvents } from "../services/calendarEvents";
import { isAbortError, resolveScheduleErrorMessage } from "../services/calendarWorkspaces";

type EventsState = {
  dataKey: string;
  requestKey: string;
  events: CalendarEventCardDto[];
  error: string | null;
};

export type UseWeekEventsResult = {
  events: CalendarEventCardDto[];
  loading: boolean;
  error: string | null;
  reload: () => void;
};

/**
 * Занятия воркспейса за неделю. При перезапросе той же недели прежние занятия
 * остаются на экране до ответа, чтобы ось времени и сетка не мигали.
 */
export function useWeekEvents(
  workspaceId: string | null,
  week: ScheduleWeekRange,
): UseWeekEventsResult {
  const [reloadToken, setReloadToken] = useState(0);
  const weekStart = week.start.getTime();
  const weekEnd = week.end.getTime();
  const dataKey = `${workspaceId ?? ""}|${weekStart}|${weekEnd}`;
  const requestKey = `${dataKey}|${reloadToken}`;
  const [state, setState] = useState<EventsState>({
    dataKey: "",
    requestKey: "",
    events: [],
    error: null,
  });

  useEffect(() => {
    if (workspaceId === null) {
      return;
    }
    const controller = new AbortController();
    const range = { start: new Date(weekStart), end: new Date(weekEnd) };

    fetchWeekEvents(workspaceId, range, controller.signal)
      .then((events) => {
        if (controller.signal.aborted) {
          return;
        }
        setState({ dataKey, requestKey, events, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setState({
          dataKey,
          requestKey,
          events: [],
          error: resolveScheduleErrorMessage(err),
        });
      });

    return () => {
      controller.abort();
    };
  }, [dataKey, requestKey, weekEnd, weekStart, workspaceId]);

  const reload = useCallback(() => {
    setReloadToken((prev) => prev + 1);
  }, []);

  const sameData = state.dataKey === dataKey;
  const loading = workspaceId === null || state.requestKey !== requestKey;

  return {
    events: sameData ? state.events : [],
    loading,
    error: loading ? null : state.error,
    reload,
  };
}
