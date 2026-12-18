"use client";

import { useCallback, useEffect, useState } from "react";
import type { ProjectCardDto } from "@/types/api/projects";
import {
  fetchProjects,
  isAbortError,
  resolveProjectsErrorMessage,
} from "../services/projects";

type ProjectsListState = {
  token: number;
  projects: ProjectCardDto[];
  error: string | null;
};

export type UseProjectsListResult = {
  projects: ProjectCardDto[];
  loading: boolean;
  error: string | null;
  reload: () => void;
};

export function useProjectsList(): UseProjectsListResult {
  const [reloadToken, setReloadToken] = useState(0);
  const [state, setState] = useState<ProjectsListState>({
    token: -1,
    projects: [],
    error: null,
  });

  useEffect(() => {
    const controller = new AbortController();

    fetchProjects(controller.signal)
      .then((projects) => {
        if (controller.signal.aborted) {
          return;
        }
        setState({ token: reloadToken, projects, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setState({
          token: reloadToken,
          projects: [],
          error: resolveProjectsErrorMessage(err),
        });
      });

    return () => {
      controller.abort();
    };
  }, [reloadToken]);

  const reload = useCallback(() => {
    setReloadToken((prev) => prev + 1);
  }, []);

  const isPending = state.token !== reloadToken;

  return {
    projects: isPending ? [] : state.projects,
    loading: isPending,
    error: isPending ? null : state.error,
    reload,
  };
}
