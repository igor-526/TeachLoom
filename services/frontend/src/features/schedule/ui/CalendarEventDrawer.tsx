"use client";

import { Alert, App, Button, Drawer, Flex, Form, Input, Select } from "antd";
import { useRef, useState } from "react";
import type { CalendarEventDetailsRequestDto } from "@/types/api/calendarEvents";
import type { CalendarStatusSettingsDto } from "@/types/api/calendarStatuses";
import type { CalendarEventEditorState, CalendarEventFormErrors, CalendarEventFormValues } from "@/types/ui/schedule";
import {
  CALENDAR_EVENT_COMMENT_MAX_LENGTH,
  checkCalendarEventForm,
  countCommentCodePoints,
} from "../services/calendarEvents";
import { resolveScheduleErrorMessage } from "../services/calendarWorkspaces";
import { formatEventParticipant, type ScheduleParticipants } from "../services/participants";
import { formatFullDate, formatTimeRange } from "../services/scheduleWeek";
import { CalendarEventFields, EMPTY_EVENT_FORM } from "./CalendarEventFields";

type CalendarEventDrawerProps = {
  editor: CalendarEventEditorState | null;
  participants: ScheduleParticipants;
  settings: CalendarStatusSettingsDto | null;
  onClose: () => void;
  save: (details: CalendarEventDetailsRequestDto, values: CalendarEventFormValues) => Promise<void>;
};

type CalendarEventDrawerFormProps = Omit<CalendarEventDrawerProps, "editor"> & {
  editor: CalendarEventEditorState;
  saving: boolean;
  setSaving: (saving: boolean) => void;
};

function CalendarEventDrawerForm({
  editor, participants, settings, onClose, save, saving, setSaving,
}: CalendarEventDrawerFormProps) {
  const { message } = App.useApp();
  const event = editor.mode === "details" ? editor.event : null;
  const [values, setValues] = useState(EMPTY_EVENT_FORM);
  const [errors, setErrors] = useState<CalendarEventFormErrors>({});
  const [statusId, setStatusId] = useState(event?.status_id ?? "");
  const [comment, setComment] = useState(event?.comment ?? "");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const pending = useRef(false);
  const commentLength = countCommentCodePoints(comment);
  const commentError = commentLength > CALENDAR_EVENT_COMMENT_MAX_LENGTH
    ? `Комментарий не должен превышать ${CALENDAR_EVENT_COMMENT_MAX_LENGTH} символов`
    : comment.includes("\u0000") ? "Комментарий не должен содержать нулевой символ" : null;

  async function handleSubmit() {
    if (pending.current || commentError) return;
    let validatedValues = values;
    if (editor.mode === "create") {
      const check = checkCalendarEventForm(values);
      if (!check.ok) {
        setErrors(check.errors);
        return;
      }
      validatedValues = check.values;
    }
    pending.current = true;
    setSaving(true);
    setSubmitError(null);
    try {
      await save({ status_id: statusId || null, comment: comment || null }, validatedValues);
      message.success(event ? "Занятие сохранено" : "Занятие создано");
    } catch (err: unknown) {
      setSubmitError(resolveScheduleErrorMessage(err));
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return (
    <Form layout="vertical" disabled={saving} onFinish={() => void handleSubmit()}>
      {submitError && <Alert type="error" showIcon title={submitError} style={{ marginBottom: 16 }} />}
      {editor.mode === "create" ? (
        <CalendarEventFields
          dayLabel="Дата"
          day={formatFullDate(editor.date)}
          participants={participants}
          values={values}
          errors={errors}
          setValues={setValues}
          setErrors={setErrors}
        />
      ) : (
        <>
          <Form.Item label="Дата" htmlFor="event-drawer-date">
            <Input id="event-drawer-date" readOnly value={formatFullDate(new Date(editor.event.starts_at))} />
          </Form.Item>
          <Form.Item label="Время" htmlFor="event-drawer-time">
            <Input
              id="event-drawer-time"
              readOnly
              value={formatTimeRange(new Date(editor.event.starts_at), new Date(editor.event.ends_at))}
            />
          </Form.Item>
          <Form.Item label="Ученик или группа" htmlFor="event-drawer-participant">
            <Input id="event-drawer-participant" readOnly value={formatEventParticipant(editor.event, participants)} />
          </Form.Item>
        </>
      )}
      <Form.Item label="Статус" htmlFor="event-drawer-status">
        <Select
          id="event-drawer-status"
          value={statusId}
          options={[
            { value: "", label: "Без статуса" },
            ...(settings?.statuses.map(({ id, name }) => ({ value: id, label: name })) ?? []),
          ]}
          onChange={setStatusId}
        />
      </Form.Item>
      <Form.Item
        label="Комментарий"
        htmlFor="event-drawer-comment"
        validateStatus={commentError ? "error" : undefined}
        help={commentError}
      >
        <Input.TextArea
          id="event-drawer-comment"
          rows={8}
          value={comment}
          onChange={(change) => setComment(change.target.value)}
          count={{ show: true, max: CALENDAR_EVENT_COMMENT_MAX_LENGTH, strategy: countCommentCodePoints }}
        />
      </Form.Item>
      <Flex justify="end" gap={8}>
        <Button onClick={onClose}>Отмена</Button>
        <Button type="primary" htmlType="submit" loading={saving} disabled={Boolean(commentError)}>
          {event ? "Сохранить" : "Создать"}
        </Button>
      </Flex>
    </Form>
  );
}

export function CalendarEventDrawer({ editor, onClose, ...props }: CalendarEventDrawerProps) {
  const [saving, setSaving] = useState(false);

  return (
    <Drawer
      open={editor !== null}
      title={editor?.mode === "create" ? "Новое занятие" : "Подробности занятия"}
      placement="right"
      onClose={saving ? undefined : onClose}
      closable={!saving}
      keyboard={!saving}
      mask={{ closable: !saving }}
    >
      {editor && (
        <CalendarEventDrawerForm
          {...props}
          key={editor.mode === "details" ? editor.event.id : editor.date.getTime()}
          editor={editor}
          onClose={onClose}
          saving={saving}
          setSaving={setSaving}
        />
      )}
    </Drawer>
  );
}
