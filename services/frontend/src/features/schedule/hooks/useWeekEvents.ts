"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CalendarEventCardDto } from "@/types/api/calendarEvents";
import type { ScheduleWeekRange } from "@/types/ui/schedule";
import { fetchCalendarStatuses } from "@/features/settings/services/calendarStatuses";
import type { CalendarStatusSettingsDto } from "@/types/api/calendarStatuses";
import { changeCalendarEventStatus, fetchWeekEvents } from "../services/calendarEvents";
import { InvalidResponseError, isAbortError, resolveScheduleErrorMessage } from "../services/calendarWorkspaces";

type EventsState = {
  dataKey: string;
  requestKey: string;
  events: CalendarEventCardDto[];
  settings: CalendarStatusSettingsDto | null;
  error: string | null;
};

export type UseWeekEventsResult = {
  events: CalendarEventCardDto[];
  settings: CalendarStatusSettingsDto | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
  savingStatus: boolean;
  changeStatus: (eventId: string, statusId: string | null) => Promise<void>;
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
    settings: null,
    error: null,
  });

  useEffect(() => {
    if (workspaceId === null) {
      return;
    }
    const controller = new AbortController();
    const range = { start: new Date(weekStart), end: new Date(weekEnd) };

    async function loadWeek(id: string, retry = true): Promise<Pick<EventsState, "events" | "settings">> {
      const [events, settings] = await Promise.all([
        fetchWeekEvents(id, range, controller.signal),
        fetchCalendarStatuses(controller.signal),
      ]);
      const ids = new Set(settings.statuses.map((status) => status.id));
      // Занятия и настройки могли прочитаться по разные стороны удаления статуса.
      if (events.some((event) => event.status_id !== null && !ids.has(event.status_id))) {
        if (retry && !controller.signal.aborted) return loadWeek(id, false);
        throw new InvalidResponseError("Справочник статусов не соответствует расписанию");
      }
      return { events, settings };
    }

    loadWeek(workspaceId)
      .then(({ events, settings }) => {
        if (controller.signal.aborted) {
          return;
        }
        setState({ dataKey, requestKey, events, settings, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setState({
          dataKey,
          requestKey,
          events: [],
          settings: null,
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

  const pending = useRef(false);
  const [savingStatus, setSavingStatus] = useState(false);

  async function changeStatus(eventId: string, statusId: string | null) {
    if (pending.current || loading) return;
    pending.current = true;
    setSavingStatus(true);
    try {
      const updated = await changeCalendarEventStatus(eventId, statusId);
      setState((current) => current !== state ? current : {
        ...current,
        events: current.events.map((event) => event.id === eventId ? updated : event),
      });
    } catch (err) {
      resolveScheduleErrorMessage(err);
      reload();
    } finally {
      pending.current = false;
      setSavingStatus(false);
    }
  }

  return {
    settings: sameData ? state.settings : null,
    savingStatus,
    changeStatus,
    events: sameData ? state.events : [],
    loading,
    error: loading ? null : state.error,
    reload,
  };
}
