"use client";

import { useState } from "react";
import type { CalendarEventCardDto, CalendarEventDetailsRequestDto } from "@/types/api/calendarEvents";
import type { CalendarEventEditorState, CalendarEventFormValues } from "@/types/ui/schedule";
import {
  buildCalendarEventCreatePayload,
  changeCalendarEventDetails,
  createCalendarEvent,
} from "../services/calendarEvents";

export function useEventEditor(workspaceId: string | null, reloadWeek: () => void) {
  const [session, setSession] = useState<{
    workspaceId: string;
    editor: CalendarEventEditorState;
  } | null>(null);

  const editor = session?.workspaceId === workspaceId ? session.editor : null;

  function open(date: Date) {
    if (workspaceId !== null) {
      setSession({ workspaceId, editor: { mode: "create", date } });
    }
  }

  function openDetails(event: CalendarEventCardDto) {
    setSession({ workspaceId: event.workspace_id, editor: { mode: "details", event } });
  }

  function close() {
    setSession(null);
  }

  async function save(details: CalendarEventDetailsRequestDto, values: CalendarEventFormValues) {
    if (editor === null || workspaceId === null) return;
    if (editor.mode === "create") {
      await createCalendarEvent(workspaceId, {
        ...buildCalendarEventCreatePayload(values, editor.date),
        ...details,
      });
    } else {
      await changeCalendarEventDetails(editor.event.id, details);
    }
    setSession((current) => current === session ? null : current);
    reloadWeek();
  }

  return { editor, open, openDetails, close, save };
}
