"use client";

import { useCallback, useEffect, useState } from "react";
import type { FolderDetailDto } from "@/types/api/folders";
import {
  fetchFolder,
  isFolderId,
  isNotFoundError,
} from "../services/folders";
import {
  isAbortError,
  resolveProjectsErrorMessage,
} from "../services/projects";

type FolderPathState = {
  key: string;
  folder: FolderDetailDto | null;
  notFound: boolean;
  error: string | null;
};

export type UseFolderPathResult = {
  folder: FolderDetailDto | null;
  loading: boolean;
  notFound: boolean;
  error: string | null;
  reload: () => void;
};

export function useFolderPath(folderId: string | null): UseFolderPathResult {
  const [reloadToken, setReloadToken] = useState(0);
  const isValidId = folderId !== null && isFolderId(folderId);
  const requestKey = isValidId ? `${folderId}|${reloadToken}` : "";
  const [state, setState] = useState<FolderPathState>({
    key: "",
    folder: null,
    notFound: false,
    error: null,
  });

  useEffect(() => {
    if (!requestKey || folderId === null) {
      return;
    }
    const controller = new AbortController();

    fetchFolder(folderId, controller.signal)
      .then((folder) => {
        if (controller.signal.aborted) {
          return;
        }
        setState({ key: requestKey, folder, notFound: false, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        const notFound = isNotFoundError(err);
        setState({
          key: requestKey,
          folder: null,
          notFound,
          error: notFound ? null : resolveProjectsErrorMessage(err),
        });
      });

    return () => {
      controller.abort();
    };
  }, [folderId, requestKey]);

  const reload = useCallback(() => {
    setReloadToken((prev) => prev + 1);
  }, []);

  if (folderId === null) {
    return { folder: null, loading: false, notFound: false, error: null, reload };
  }
  if (!isValidId) {
    return { folder: null, loading: false, notFound: true, error: null, reload };
  }
  if (state.key !== requestKey) {
    return { folder: null, loading: true, notFound: false, error: null, reload };
  }
  return {
    folder: state.folder,
    loading: false,
    notFound: state.notFound,
    error: state.error,
    reload,
  };
}
