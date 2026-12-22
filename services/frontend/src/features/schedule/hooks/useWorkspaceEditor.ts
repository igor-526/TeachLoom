"use client";

import { useCallback, useState } from "react";
import type {
  CalendarWorkspaceCardDto,
  CalendarWorkspaceWriteRequestDto,
} from "@/types/api/calendarWorkspaces";
import type { WorkspaceModalState } from "@/types/ui/schedule";
import {
  createCalendarWorkspace,
  deleteCalendarWorkspace,
  renameCalendarWorkspace,
} from "../services/calendarWorkspaces";

export type UseWorkspaceEditorResult = {
  modal: WorkspaceModalState | null;
  openCreate: () => void;
  openEdit: (workspace: CalendarWorkspaceCardDto) => void;
  close: () => void;
  /** Создание или переименование — по режиму открытого окна. */
  save: (payload: CalendarWorkspaceWriteRequestDto) => Promise<CalendarWorkspaceCardDto>;
  remove: (workspaceId: string) => Promise<void>;
};

export function useWorkspaceEditor(): UseWorkspaceEditorResult {
  const [modal, setModal] = useState<WorkspaceModalState | null>(null);

  const openCreate = useCallback(() => {
    setModal({ mode: "create" });
  }, []);

  const openEdit = useCallback((workspace: CalendarWorkspaceCardDto) => {
    setModal({ mode: "edit", workspace });
  }, []);

  const close = useCallback(() => {
    setModal(null);
  }, []);

  const save = useCallback(
    (payload: CalendarWorkspaceWriteRequestDto) =>
      modal?.mode === "edit"
        ? renameCalendarWorkspace(modal.workspace.id, payload)
        : createCalendarWorkspace(payload),
    [modal],
  );

  const remove = useCallback(async (workspaceId: string) => {
    await deleteCalendarWorkspace(workspaceId);
  }, []);

  return { modal, openCreate, openEdit, close, save, remove };
}
