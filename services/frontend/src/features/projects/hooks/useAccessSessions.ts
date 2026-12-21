"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  AccessSessionsPeriod,
  ProjectAccessSessionsDto,
} from "@/types/api/accessSession";
import { listAccessSessions } from "../services/accessSessions";
import { isAbortError, resolveProjectsErrorMessage } from "../services/projects";

type AccessSessionsState = {
  key: string | null;
  rows: ProjectAccessSessionsDto[];
  error: string | null;
};

export type UseAccessSessionsResult = {
  rows: ProjectAccessSessionsDto[];
  loading: boolean;
  error: string | null;
  reload: () => void;
};

export function useAccessSessions(
  projectName: string | null,
  period: AccessSessionsPeriod,
): UseAccessSessionsResult {
  const [reloadToken, setReloadToken] = useState(0);
  const [state, setState] = useState<AccessSessionsState>({
    key: null,
    rows: [],
    error: null,
  });

  const fromIso = period.from.toISOString();
  const toIso = period.to.toISOString();
  const requestKey =
    projectName === null ? null : `${projectName}|${fromIso}|${toIso}|${reloadToken}`;

  useEffect(() => {
    if (projectName === null || requestKey === null) {
      return;
    }

    const controller = new AbortController();

    listAccessSessions(projectName, new Date(fromIso), new Date(toIso), controller.signal)
      .then((rows) => {
        if (controller.signal.aborted) {
          return;
        }
        setState({ key: requestKey, rows, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setState({
          key: requestKey,
          rows: [],
          error: resolveProjectsErrorMessage(err),
        });
      });

    return () => {
      controller.abort();
    };
  }, [projectName, fromIso, toIso, requestKey]);

  const reload = useCallback(() => {
    setReloadToken((prev) => prev + 1);
  }, []);

  if (requestKey === null) {
    return { rows: [], loading: false, error: null, reload };
  }

  if (state.key !== requestKey) {
    return { rows: [], loading: true, error: null, reload };
  }

  return { rows: state.rows, loading: false, error: state.error, reload };
}
