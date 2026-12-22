"use client";

import { Alert, App, Button, Dropdown } from "antd";
import { useCallback, useMemo, useState } from "react";
import type { CalendarWorkspaceCardDto } from "@/types/api/calendarWorkspaces";
import type { EventContextMenu, WorkspaceModalState } from "@/types/ui/schedule";
import { TableViewLayout } from "@/ui";
import { useCalendarWorkspaces } from "../hooks/useCalendarWorkspaces";
import { useEventEditor } from "../hooks/useEventEditor";
import { useEventInteractions } from "../hooks/useEventInteractions";
import { useScheduleParticipants } from "../hooks/useScheduleParticipants";
import { useScheduleUrlState } from "../hooks/useScheduleUrlState";
import { useWeekEvents } from "../hooks/useWeekEvents";
import { useWorkspaceEditor } from "../hooks/useWorkspaceEditor";
import {
  isNotFoundError,
  resolveScheduleErrorMessage,
} from "../services/calendarWorkspaces";
import { buildWeekCalendarEvents } from "../services/participants";
import { computeTimeAxisBounds, getWeekRange } from "../services/scheduleWeek";
import { CalendarEventFormModal } from "./CalendarEventFormModal";
import { WeekCalendar } from "./WeekCalendar";
import { WeekSwitcher } from "./WeekSwitcher";
import { WorkspaceFormModal } from "./WorkspaceFormModal";
import { WorkspaceSelect } from "./WorkspaceSelect";
import "./schedule.css";

export function ScheduleScreen() {
  const { message, modal } = App.useApp();
  const [menu, setMenu] = useState<EventContextMenu | null>(null);
  const url = useScheduleUrlState();
  const workspaces = useCalendarWorkspaces(url.workspaceId);
  const selectedId = workspaces.selected?.id ?? null;
  const week = useMemo(() => getWeekRange(url.monday), [url.monday]);
  const weekEvents = useWeekEvents(selectedId, week);
  const participants = useScheduleParticipants();
  const workspaceEditor = useWorkspaceEditor();
  const eventEditor = useEventEditor(selectedId);
  const interactions = useEventInteractions(weekEvents.reload);

  const calendarEvents = useMemo(
    () => buildWeekCalendarEvents(weekEvents.events, participants.participants),
    [participants.participants, weekEvents.events],
  );
  const axis = useMemo(
    () => computeTimeAxisBounds(calendarEvents, week),
    [calendarEvents, week],
  );

  const { setWorkspace } = url;
  const selectWorkspace = useCallback(
    (workspace: CalendarWorkspaceCardDto) => {
      setWorkspace(workspace.is_main ? null : workspace.id);
    },
    [setWorkspace],
  );

  const handleWorkspaceSaved = (
    workspace: CalendarWorkspaceCardDto,
    mode: WorkspaceModalState["mode"],
  ) => {
    workspaceEditor.close();
    if (mode === "create") {
      setWorkspace(workspace.id);
    }
    workspaces.reload();
  };

  const confirmDeleteWorkspace = (workspace: CalendarWorkspaceCardDto) => {
    modal.confirm({
      title: `Удалить воркспейс «${workspace.name}»?`,
      content: "Все занятия этого воркспейса будут удалены.",
      okText: "Удалить",
      okButtonProps: { danger: true },
      cancelText: "Отмена",
      onOk: async () => {
        try {
          await workspaceEditor.remove(workspace.id);
          message.success(`Воркспейс «${workspace.name}» удалён`);
        } catch (err: unknown) {
          resolveScheduleErrorMessage(err);
          if (!isNotFoundError(err)) {
            return;
          }
        }
        if (workspace.id === selectedId) {
          setWorkspace(null);
        }
        workspaces.reload();
      },
    });
  };

  const confirmDeleteEvent = useCallback(
    (eventId: string) => {
      modal.confirm({
        title: "Удалить занятие?",
        okText: "Удалить",
        okButtonProps: { danger: true },
        cancelText: "Отмена",
        onOk: () => interactions.removeEvent(eventId),
      });
    },
    [interactions, modal],
  );

  const handleEventCreated = () => {
    eventEditor.close();
    weekEvents.reload();
  };

  const loadError = workspaces.error ?? weekEvents.error ?? participants.error;
  const retry = () => {
    if (workspaces.error) {
      workspaces.reload();
    }
    if (weekEvents.error) {
      weekEvents.reload();
    }
    if (participants.error) {
      participants.reload();
    }
  };

  return (
    <>
      <TableViewLayout
        className="schedule-screen"
        toolbar={
          <>
            <div className="schedule-toolbar__workspace">
              <WorkspaceSelect
                workspaces={workspaces.workspaces}
                selectedId={selectedId}
                loading={workspaces.loading}
                onSelect={selectWorkspace}
                onCreate={workspaceEditor.openCreate}
                onEdit={workspaceEditor.openEdit}
                onDelete={confirmDeleteWorkspace}
              />
            </div>
            <WeekSwitcher monday={url.monday} onChange={url.setWeek} />
          </>
        }
      >
        {loadError ? (
          <div className="schedule-screen__alert">
            <Alert
              type="error"
              showIcon
              title={loadError}
              action={
                <Button size="small" onClick={retry}>
                  Повторить
                </Button>
              }
            />
          </div>
        ) : (
          <WeekCalendar
            monday={url.monday}
            axis={axis}
            events={calendarEvents}
            onAddEvent={eventEditor.open}
            onEventTimeChange={(change) => void interactions.changeTime(change)}
            onEventContextMenu={setMenu}
          />
        )}
      </TableViewLayout>

      {menu && (
        <Dropdown
          key={`${menu.eventId}:${menu.left}:${menu.top}`}
          open
          autoFocus
          trigger={["click"]}
          onOpenChange={(open) => {
            if (!open) setMenu(null);
          }}
          menu={{
            items: [{ key: "delete", label: "Удалить занятие", danger: true }],
            onClick: () => {
              setMenu(null);
              confirmDeleteEvent(menu.eventId);
            },
          }}
        >
          <span
            className="schedule-menu-anchor"
            style={{ left: menu.left, top: menu.top }}
          />
        </Dropdown>
      )}
      <WorkspaceFormModal
        state={workspaceEditor.modal}
        onClose={workspaceEditor.close}
        onSaved={handleWorkspaceSaved}
        save={workspaceEditor.save}
      />
      <CalendarEventFormModal
        date={eventEditor.date}
        participants={participants.participants}
        onClose={eventEditor.close}
        onCreated={handleEventCreated}
        save={eventEditor.save}
      />
    </>
  );
}
