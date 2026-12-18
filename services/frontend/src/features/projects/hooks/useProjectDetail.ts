"use client";

import { useCallback, useEffect, useState } from "react";
import type { ProjectDetailDto } from "@/types/api/projects";
import {
  fetchProjectDetail,
  isAbortError,
  resolveProjectsErrorMessage,
} from "../services/projects";

type ProjectDetailState = {
  key: string | null;
  project: ProjectDetailDto | null;
  error: string | null;
};

export type UseProjectDetailResult = {
  project: ProjectDetailDto | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
};

export function useProjectDetail(
  projectName: string | null,
): UseProjectDetailResult {
  const [trackedName, setTrackedName] = useState<string | null>(projectName);
  const [reloadToken, setReloadToken] = useState(0);
  const [state, setState] = useState<ProjectDetailState>({
    key: null,
    project: null,
    error: null,
  });

  let effectiveToken = reloadToken;
  if (trackedName !== projectName) {
    effectiveToken = reloadToken + 1;
    setTrackedName(projectName);
    setReloadToken(effectiveToken);
  }

  const requestKey =
    projectName === null ? null : `${projectName}:${effectiveToken}`;

  useEffect(() => {
    if (projectName === null || requestKey === null) {
      return;
    }

    const controller = new AbortController();

    fetchProjectDetail(projectName, controller.signal)
      .then((project) => {
        if (controller.signal.aborted) {
          return;
        }
        setState({ key: requestKey, project, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setState({
          key: requestKey,
          project: null,
          error: resolveProjectsErrorMessage(err),
        });
      });

    return () => {
      controller.abort();
    };
  }, [projectName, requestKey]);

  const reload = useCallback(() => {
    if (projectName !== null) {
      setReloadToken((prev) => prev + 1);
    }
  }, [projectName]);

  if (requestKey === null) {
    return { project: null, loading: false, error: null, reload };
  }

  if (state.key !== requestKey) {
    return { project: null, loading: true, error: null, reload };
  }

  return {
    project: state.project,
    loading: false,
    error: state.error,
    reload,
  };
}
