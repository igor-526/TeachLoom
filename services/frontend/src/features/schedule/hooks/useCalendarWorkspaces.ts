"use client";

import { useCallback, useEffect, useState } from "react";
import type { CalendarWorkspaceCardDto } from "@/types/api/calendarWorkspaces";
import {
  fetchCalendarWorkspaces,
  isAbortError,
  resolveScheduleErrorMessage,
  resolveSelectedWorkspace,
} from "../services/calendarWorkspaces";

type WorkspacesState = {
  key: number;
  workspaces: CalendarWorkspaceCardDto[];
  error: string | null;
};

export type UseCalendarWorkspacesResult = {
  workspaces: CalendarWorkspaceCardDto[];
  /** `null`, пока список не загружен или в нём ещё нет воркспейса из адреса. */
  selected: CalendarWorkspaceCardDto | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
};

/** Список воркспейсов в порядке backend и выбранный: из адреса либо основной. */
export function useCalendarWorkspaces(
  requestedId: string | null,
): UseCalendarWorkspacesResult {
  const [reloadToken, setReloadToken] = useState(0);
  const [state, setState] = useState<WorkspacesState>({
    key: -1,
    workspaces: [],
    error: null,
  });

  useEffect(() => {
    const controller = new AbortController();

    fetchCalendarWorkspaces(controller.signal)
      .then((workspaces) => {
        if (controller.signal.aborted) {
          return;
        }
        setState({ key: reloadToken, workspaces, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setState({
          key: reloadToken,
          workspaces: [],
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
    requestedId !== null && state.workspaces.some((item) => item.id === requestedId);
  // Новый воркспейс попадает в адрес раньше, чем в перезапрошенный список:
  // до ответа не подменяем его основным, чтобы не запрашивать чужую неделю.
  const waitingForRequested = loading && requestedId !== null && !requestedKnown;
  const selected =
    state.key === -1 || waitingForRequested
      ? null
      : resolveSelectedWorkspace(state.workspaces, requestedId);

  return {
    workspaces: state.workspaces,
    selected,
    loading,
    error: loading ? null : state.error,
    reload,
  };
}
