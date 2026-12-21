"use client";

import { useCallback, useState } from "react";
import type {
  FolderActionsRequestDto,
  FolderCardDto,
  FolderCreateRequestDto,
  FolderUpdateRequestDto,
} from "@/types/api/folders";
import {
  applyFolderActions,
  createFolder,
  updateFolder,
} from "../services/folders";

export type UseFolderActionsResult = {
  pending: boolean;
  create: (payload: FolderCreateRequestDto) => Promise<FolderCardDto>;
  update: (
    folderId: string,
    payload: FolderUpdateRequestDto,
  ) => Promise<FolderCardDto>;
  apply: (payload: FolderActionsRequestDto) => Promise<void>;
};

/** Изменения дерева папок: после успеха вызывает `onChanged`, ошибки пробрасывает. */
export function useFolderActions(onChanged: () => void): UseFolderActionsResult {
  const [pending, setPending] = useState(false);

  const run = useCallback(
    async <T,>(operation: () => Promise<T>) => {
      setPending(true);
      try {
        const result = await operation();
        onChanged();
        return result;
      } finally {
        setPending(false);
      }
    },
    [onChanged],
  );

  const create = useCallback(
    (payload: FolderCreateRequestDto) => run(() => createFolder(payload)),
    [run],
  );

  const update = useCallback(
    (folderId: string, payload: FolderUpdateRequestDto) =>
      run(() => updateFolder(folderId, payload)),
    [run],
  );

  const apply = useCallback(
    async (payload: FolderActionsRequestDto) => {
      await run(() => applyFolderActions(payload));
    },
    [run],
  );

  return { pending, create, update, apply };
}
