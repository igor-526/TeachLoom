"use client";

import { useCallback, useEffect, useState } from "react";
import type { CalendarTemplateWeekCardDto } from "@/types/api/calendarTemplateWeeks";
import { isAbortError, resolveScheduleErrorMessage } from "../services/calendarWorkspaces";
import { fetchTemplateWeeks } from "../services/calendarTemplateWeeks";

type LoadState = {
  dataKey: string | null;
  requestKey: string;
  items: CalendarTemplateWeekCardDto[];
  error: string | null;
};

export type UseTemplateWeeksResult = {
  items: CalendarTemplateWeekCardDto[];
  loading: boolean;
  error: string | null;
  reload: () => void;
};

/**
 * Недели выбранного шаблона по позиции. При перезапросе того же объекта прежние данные
 * остаются на экране до ответа, чтобы сетка не мигала.
 */
export function useTemplateWeeks(templateId: string | null): UseTemplateWeeksResult {
  const [reloadToken, setReloadToken] = useState(0);
  const requestKey = `${templateId ?? ""}|${reloadToken}`;
  const [state, setState] = useState<LoadState>({
    dataKey: null,
    requestKey: "",
    items: [],
    error: null,
  });

  useEffect(() => {
    if (templateId === null) {
      return;
    }
    const controller = new AbortController();

    fetchTemplateWeeks(templateId, controller.signal)
      .then((items) => {
        if (controller.signal.aborted) {
          return;
        }
        setState({ dataKey: templateId, requestKey, items, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setState({
          dataKey: templateId,
          requestKey,
          items: [],
          error: resolveScheduleErrorMessage(err),
        });
      });

    return () => {
      controller.abort();
    };
  }, [templateId, requestKey]);

  const reload = useCallback(() => {
    setReloadToken((prev) => prev + 1);
  }, []);

  const loading = templateId === null || state.requestKey !== requestKey;

  return {
    items: templateId !== null && state.dataKey === templateId ? state.items : [],
    loading,
    error: loading ? null : state.error,
    reload,
  };
}
