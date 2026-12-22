"use client";

import { SnippetsOutlined } from "@ant-design/icons";
import { Alert, App, Button } from "antd";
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
import { buildCalendarEventCreatePayload } from "../services/calendarEvents";
import { buildTemplatesHref } from "../services/calendarTemplates";
import {
  isNotFoundError,
  resolveScheduleErrorMessage,
} from "../services/calendarWorkspaces";
import { buildWeekCalendarEvents } from "../services/participants";
import { computeTimeAxisBounds, getWeekRange } from "../services/scheduleWeek";
import { CalendarEventFormModal } from "./CalendarEventFormModal";
import { EventContextMenuDropdown } from "./EventContextMenuDropdown";
import { RouteIconButton } from "./RouteIconButton";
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
    () => buildWeekCalendarEvents(weekEvents.events, participants.participants, weekEvents.settings),
    [participants.participants, weekEvents.events, weekEvents.settings],
  );
  const axis = useMemo(
    () => computeTimeAxisBounds(calendarEvents, week),
    [calendarEvents, week],
  );

  const { setWorkspace } = url;
  const selectedWorkspace = workspaces.selected;
  const templatesHref = buildTemplatesHref(
    selectedWorkspace && !selectedWorkspace.is_main ? selectedWorkspace.id : null,
    url.monday,
  );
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
              <RouteIconButton
                tooltip="Шаблоны"
                icon={<SnippetsOutlined />}
                href={templatesHref}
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

      <EventContextMenuDropdown
        menu={menu && weekEvents.events.some((event) => event.id === menu.eventId) ? menu : null}
        settings={weekEvents.settings}
        statusId={weekEvents.events.find((event) => event.id === menu?.eventId)?.status_id ?? null}
        onStatusChange={weekEvents.changeStatus}
        busy={weekEvents.savingStatus || weekEvents.loading}
        onClose={() => setMenu(null)}
        onDelete={interactions.removeEvent}
      />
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
        save={(values, date) => eventEditor.save(buildCalendarEventCreatePayload(values, date))}
      />
    </>
  );
}
