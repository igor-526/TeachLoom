"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  FolderCardDto,
  FolderSortBy,
  FoldersQueryDto,
} from "@/types/api/folders";
import type { SortDir } from "@/types/api/projects";
import {
  buildFoldersQueryString,
  fetchFolders,
} from "../services/folders";
import {
  isAbortError,
  resolveProjectsErrorMessage,
} from "../services/projects";

type FoldersListState = {
  key: string;
  folders: FolderCardDto[];
  error: string | null;
};

export type UseFoldersListResult = {
  folders: FolderCardDto[];
  loading: boolean;
  error: string | null;
  reload: () => void;
};

function parseFoldersQueryKey(queryKey: string): FoldersQueryDto {
  const params = new URLSearchParams(queryKey);
  return {
    parentId: params.get("parent_id"),
    name: params.get("name") ?? undefined,
    description: params.get("description") ?? undefined,
    sortBy: (params.get("sort_by") as FolderSortBy | null) ?? null,
    sortDir: (params.get("sort_dir") as SortDir | null) ?? null,
  };
}

export function useFoldersList(
  query: FoldersQueryDto,
  enabled: boolean,
): UseFoldersListResult {
  const queryKey = buildFoldersQueryString(query);
  const [reloadToken, setReloadToken] = useState(0);
  const requestKey = enabled ? `${queryKey}|${reloadToken}` : "";
  const [state, setState] = useState<FoldersListState>({
    key: "",
    folders: [],
    error: null,
  });

  useEffect(() => {
    if (!requestKey) {
      return;
    }
    const controller = new AbortController();

    fetchFolders(parseFoldersQueryKey(queryKey), controller.signal)
      .then((folders) => {
        if (controller.signal.aborted) {
          return;
        }
        setState({ key: requestKey, folders, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setState({
          key: requestKey,
          folders: [],
          error: resolveProjectsErrorMessage(err),
        });
      });

    return () => {
      controller.abort();
    };
  }, [queryKey, requestKey]);

  const reload = useCallback(() => {
    setReloadToken((prev) => prev + 1);
  }, []);

  if (!requestKey) {
    return { folders: [], loading: false, error: null, reload };
  }

  const isPending = state.key !== requestKey;

  return {
    folders: isPending ? [] : state.folders,
    loading: isPending,
    error: isPending ? null : state.error,
    reload,
  };
}
