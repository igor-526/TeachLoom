"use client";

import { useCallback, useEffect, useState } from "react";
import type { CalendarTemplateCardDto } from "@/types/api/calendarTemplates";
import { fetchCalendarTemplates, resolveSelectedTemplate } from "../services/calendarTemplates";
import { isAbortError, resolveScheduleErrorMessage } from "../services/calendarWorkspaces";

type TemplatesState = {
  key: number;
  templates: CalendarTemplateCardDto[];
  error: string | null;
};

export type UseCalendarTemplatesResult = {
  templates: CalendarTemplateCardDto[];
  /** `null`, пока список не загружен, он пуст или в нём ещё нет шаблона из адреса. */
  selected: CalendarTemplateCardDto | null;
  /** Список хотя бы раз загружен (в том числе пустой). */
  loaded: boolean;
  loading: boolean;
  error: string | null;
  reload: () => void;
};

/** Список шаблонов в порядке backend и выбранный: из адреса либо первый. */
export function useCalendarTemplates(requestedId: string | null): UseCalendarTemplatesResult {
  const [reloadToken, setReloadToken] = useState(0);
  const [state, setState] = useState<TemplatesState>({
    key: -1,
    templates: [],
    error: null,
  });

  useEffect(() => {
    const controller = new AbortController();

    fetchCalendarTemplates(controller.signal)
      .then((templates) => {
        if (controller.signal.aborted) {
          return;
        }
        setState({ key: reloadToken, templates, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setState({
          key: reloadToken,
          templates: [],
          error: resolveScheduleErrorMessage(err),
        });
      });

    return () => {
      controller.abort();
    };
  }, [reloadToken]);

  const reload = useCallback(() => {
    setReloadToken((prev) => prev + 1);
  }, []);

  const loading = state.key !== reloadToken;
  const requestedKnown =
    requestedId !== null && state.templates.some((item) => item.id === requestedId);
  // Новый шаблон попадает в адрес раньше, чем в перезапрошенный список:
  // до ответа не подменяем его первым, чтобы не запрашивать чужие недели.
  const waitingForRequested = loading && requestedId !== null && !requestedKnown;
  const selected =
    state.key === -1 || waitingForRequested
      ? null
      : resolveSelectedTemplate(state.templates, requestedId);

  return {
    templates: state.templates,
    selected,
    loaded: state.key !== -1,
    loading,
    error: loading ? null : state.error,
    reload,
  };
}
