"use client";

import { ArrowLeftOutlined, PlusOutlined } from "@ant-design/icons";
import { Alert, App, Button, Empty } from "antd";
import { useCallback, useMemo, useState } from "react";
import type { CalendarTemplateCardDto } from "@/types/api/calendarTemplates";
import type { CalendarTemplateWeekCardDto } from "@/types/api/calendarTemplateWeeks";
import type { EventContextMenu } from "@/types/ui/schedule";
import type { TemplateModalState } from "@/types/ui/scheduleTemplates";
import { TableViewLayout } from "@/ui";
import { useCalendarTemplates } from "../hooks/useCalendarTemplates";
import { useCalendarWorkspaces } from "../hooks/useCalendarWorkspaces";
import { useScheduleParticipants } from "../hooks/useScheduleParticipants";
import { useScheduleTemplatesUrlState } from "../hooks/useScheduleTemplatesUrlState";
import { useTemplateApply } from "../hooks/useTemplateApply";
import { useTemplateEditor } from "../hooks/useTemplateEditor";
import { useTemplateEventEditor } from "../hooks/useTemplateEventEditor";
import { useTemplateEventInteractions } from "../hooks/useTemplateEventInteractions";
import { useTemplateWeekActions } from "../hooks/useTemplateWeekActions";
import { useTemplateWeekEvents } from "../hooks/useTemplateWeekEvents";
import { useTemplateWeeks } from "../hooks/useTemplateWeeks";
import {
  TEMPLATE_REFERENCE_MONDAY,
  buildTemplateWeekCalendarEvents,
  formatTemplateWeekday,
} from "../services/calendarTemplateEvents";
import { formatApplyResult, getBrowserTimeZone } from "../services/calendarTemplates";
import { resolveTemplateWeek } from "../services/calendarTemplateWeeks";
import { isNotFoundError, resolveScheduleErrorMessage } from "../services/calendarWorkspaces";
import { computeTimeAxisBounds, formatWeekdayShort, getWeekRange } from "../services/scheduleWeek";
import { CalendarEventFormModal } from "./CalendarEventFormModal";
import { EventContextMenuDropdown } from "./EventContextMenuDropdown";
import { RouteIconButton } from "./RouteIconButton";
import { TemplateApplyModal } from "./TemplateApplyModal";
import { TemplateFormModal } from "./TemplateFormModal";
import { TemplateSelect } from "./TemplateSelect";
import { TemplateWeekControls } from "./TemplateWeekControls";
import { WeekCalendar } from "./WeekCalendar";
import "./schedule.css";

const TEMPLATE_WEEK_RANGE = getWeekRange(TEMPLATE_REFERENCE_MONDAY);

export function ScheduleTemplatesScreen() {
  const { message, modal } = App.useApp();
  const [menu, setMenu] = useState<EventContextMenu | null>(null);
  const url = useScheduleTemplatesUrlState();
  const templates = useCalendarTemplates(url.templateId);
  const template = templates.selected;
  const templateId = template?.id ?? null;
  const weeks = useTemplateWeeks(templateId);
  // Пока список недель перечитывается после действия, номер в адресе может указывать
  // на новую или удалённую неделю: занятия запрашиваются только по актуальному списку.
  const shownWeek = resolveTemplateWeek(weeks.items, url.templateWeek);
  const currentWeek = weeks.loading ? null : shownWeek;
  const weekEvents = useTemplateWeekEvents(currentWeek?.id ?? null);
  const participants = useScheduleParticipants();
  const workspaces = useCalendarWorkspaces(url.workspaceId);
  const templateEditor = useTemplateEditor();
  const eventEditor = useTemplateEventEditor(currentWeek?.id ?? null);
  const interactions = useTemplateEventInteractions(weekEvents.reload);
  const applyDialog = useTemplateApply(templateId);

  const { setTemplate, setTemplateWeek } = url;
  const openWeek = useCallback(
    (position: number) => {
      if (templateId !== null) {
        setTemplateWeek(templateId, position);
      }
    },
    [setTemplateWeek, templateId],
  );
  const weekActions = useTemplateWeekActions(templateId, {
    openWeek,
    reloadWeeks: weeks.reload,
    reloadEvents: weekEvents.reload,
  });

  const calendarEvents = useMemo(
    () => buildTemplateWeekCalendarEvents(weekEvents.items, participants.participants),
    [participants.participants, weekEvents.items],
  );
  const axis = useMemo(
    () => computeTimeAxisBounds(calendarEvents, TEMPLATE_WEEK_RANGE),
    [calendarEvents],
  );

  const handleTemplateSaved = (
    saved: CalendarTemplateCardDto,
    mode: TemplateModalState["mode"],
  ) => {
    templateEditor.close();
    if (mode === "create") {
      setTemplate(saved.id);
    }
    templates.reload();
  };

  const confirmDeleteTemplate = (target: CalendarTemplateCardDto) => {
    modal.confirm({
      title: `Удалить шаблон «${target.name}»?`,
      content:
        "Недели и занятия шаблона будут удалены безвозвратно. " +
        "Уже созданные занятия расписания не изменятся.",
      okText: "Удалить",
      okButtonProps: { danger: true },
      cancelText: "Отмена",
      onOk: async () => {
        try {
          await templateEditor.remove(target.id);
          message.success(`Шаблон «${target.name}» удалён`);
        } catch (err: unknown) {
          resolveScheduleErrorMessage(err);
          if (!isNotFoundError(err)) {
            return;
          }
        }
        if (target.id === templateId) {
          setTemplate(null);
        }
        templates.reload();
      },
    });
  };

  const confirmClearWeek = (week: CalendarTemplateWeekCardDto) => {
    modal.confirm({
      title: `Очистить неделю ${week.position}?`,
      content: "Все занятия этой недели шаблона будут удалены. Расписание не изменится.",
      okText: "Очистить",
      okButtonProps: { danger: true },
      cancelText: "Отмена",
      onOk: () => weekActions.clearWeek(week),
    });
  };

  const confirmDeleteWeek = (week: CalendarTemplateWeekCardDto) => {
    modal.confirm({
      title: `Удалить неделю ${week.position}?`,
      content: "Неделя и её занятия будут удалены, следующие недели сдвинутся.",
      okText: "Удалить",
      okButtonProps: { danger: true },
      cancelText: "Отмена",
      onOk: () => weekActions.deleteWeek(week, weeks.items.length),
    });
  };

  const handleEventCreated = () => {
    eventEditor.close();
    weekEvents.reload();
  };

  const loadError =
    templates.error ?? weeks.error ?? weekEvents.error ?? participants.error;
  const retry = () => {
    if (templates.error) {
      templates.reload();
    }
    if (weeks.error) {
      weeks.reload();
    }
    if (weekEvents.error) {
      weekEvents.reload();
    }
    if (participants.error) {
      participants.reload();
    }
  };

  const renderBody = () => {
    if (loadError) {
      return (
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
      );
    }
    if (templates.loaded && !templates.loading && templates.templates.length === 0) {
      return (
        <div className="schedule-screen__empty">
          <Empty description="Шаблонов пока нет">
            <Button type="primary" icon={<PlusOutlined />} onClick={templateEditor.openCreate}>
              Создать шаблон
            </Button>
          </Empty>
        </div>
      );
    }
    if (!template) {
      return null;
    }
    return (
      <WeekCalendar
        monday={TEMPLATE_REFERENCE_MONDAY}
        axis={axis}
        events={calendarEvents}
        formatDayTitle={formatWeekdayShort}
        onAddEvent={eventEditor.open}
        onEventTimeChange={(change) => void interactions.changeTime(change)}
        onEventContextMenu={setMenu}
      />
    );
  };

  return (
    <>
      <TableViewLayout
        className="schedule-screen"
        toolbar={
          <>
            <div className="schedule-toolbar__workspace">
              <RouteIconButton
                tooltip="Вернуться в расписание"
                icon={<ArrowLeftOutlined />}
                href={url.returnHref}
              />
              <TemplateSelect
                templates={templates.templates}
                selectedId={templateId}
                loading={templates.loading}
                onSelect={(selected) => setTemplate(selected.id)}
                onCreate={templateEditor.openCreate}
                onEdit={templateEditor.openEdit}
                onDelete={confirmDeleteTemplate}
              />
            </div>
            {template && shownWeek ? (
              <TemplateWeekControls
                week={shownWeek}
                weeks={weeks.items}
                disabled={weeks.loading || weekActions.busy}
                onOpenWeek={openWeek}
                onAdd={() => void weekActions.addWeek()}
                onDuplicate={() => void weekActions.duplicateWeek(shownWeek)}
                onSwap={(other) => void weekActions.swapWeeks(shownWeek, other)}
                onClear={() => confirmClearWeek(shownWeek)}
                onDelete={() => confirmDeleteWeek(shownWeek)}
                onApply={applyDialog.show}
              />
            ) : null}
          </>
        }
      >
        {renderBody()}
      </TableViewLayout>

      <EventContextMenuDropdown
        menu={menu}
        onClose={() => setMenu(null)}
        onDelete={interactions.removeEvent}
      />
      <TemplateFormModal
        state={templateEditor.modal}
        onClose={templateEditor.close}
        onSaved={handleTemplateSaved}
        save={templateEditor.save}
      />
      <CalendarEventFormModal
        date={eventEditor.date}
        participants={participants.participants}
        onClose={eventEditor.close}
        onCreated={handleEventCreated}
        save={eventEditor.save}
        dayLabel="День недели"
        formatDay={formatTemplateWeekday}
      />
      <TemplateApplyModal
        open={applyDialog.open && template !== null}
        templateName={template?.name ?? ""}
        workspaces={workspaces.workspaces}
        defaultWorkspaceId={workspaces.selected?.id ?? null}
        defaultMonday={url.monday}
        defaultWeeksCount={Math.max(weeks.items.length, 1)}
        timezone={getBrowserTimeZone()}
        onClose={applyDialog.close}
        onApplied={(result) => {
          applyDialog.close();
          message.success(formatApplyResult(result));
        }}
        apply={applyDialog.apply}
      />
    </>
  );
}
