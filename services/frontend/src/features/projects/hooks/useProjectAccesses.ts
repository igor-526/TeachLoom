"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CreateProjectAccessRequestDto,
  ProjectAccessDto,
} from "@/types/api/projectAccess";
import {
  createProjectAccess,
  deleteProjectAccess,
  listProjectAccesses,
} from "../services/projectAccess";
import { isAbortError, resolveProjectsErrorMessage } from "../services/projects";

type ProjectAccessesState = {
  key: string | null;
  items: ProjectAccessDto[];
  error: string | null;
};

export type UseProjectAccessesResult = {
  accesses: ProjectAccessDto[];
  loading: boolean;
  error: string | null;
  reload: () => void;
  createAccess: (
    payload: CreateProjectAccessRequestDto,
  ) => Promise<ProjectAccessDto>;
  deleteAccess: (accessId: string) => Promise<void>;
};

export function useProjectAccesses(
  projectName: string | null,
): UseProjectAccessesResult {
  const [trackedName, setTrackedName] = useState<string | null>(projectName);
  const [reloadToken, setReloadToken] = useState(0);
  const [state, setState] = useState<ProjectAccessesState>({
    key: null,
    items: [],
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

  const activeKeyRef = useRef<string | null>(requestKey);
  useEffect(() => {
    activeKeyRef.current = requestKey;
  }, [requestKey]);

  useEffect(() => {
    if (projectName === null || requestKey === null) {
      return;
    }

    const controller = new AbortController();

    listProjectAccesses(projectName, controller.signal)
      .then((items) => {
        if (controller.signal.aborted) {
          return;
        }
        setState({ key: requestKey, items, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setState({
          key: requestKey,
          items: [],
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

  const createAccess = useCallback(
    async (
      payload: CreateProjectAccessRequestDto,
    ): Promise<ProjectAccessDto> => {
      if (projectName === null || requestKey === null) {
        throw new Error("Проект не выбран");
      }
      const created = await createProjectAccess(projectName, payload);
      if (activeKeyRef.current === requestKey) {
        setState((prev) =>
          prev.key === requestKey
            ? { key: requestKey, items: [created, ...prev.items], error: null }
            : prev,
        );
      }
      return created;
    },
    [projectName, requestKey],
  );

  const deleteAccess = useCallback(
    async (accessId: string): Promise<void> => {
      await deleteProjectAccess(accessId);
      if (requestKey !== null && activeKeyRef.current === requestKey) {
        setState((prev) =>
          prev.key === requestKey
            ? {
                key: requestKey,
                items: prev.items.filter((item) => item.id !== accessId),
                error: prev.error,
              }
            : prev,
        );
      }
    },
    [requestKey],
  );

  if (requestKey === null) {
    return {
      accesses: [],
      loading: false,
      error: null,
      reload,
      createAccess,
      deleteAccess,
    };
  }

  if (state.key !== requestKey) {
    return {
      accesses: [],
      loading: true,
      error: null,
      reload,
      createAccess,
      deleteAccess,
    };
  }

  return {
    accesses: state.items,
    loading: false,
    error: state.error,
    reload,
    createAccess,
    deleteAccess,
  };
}
