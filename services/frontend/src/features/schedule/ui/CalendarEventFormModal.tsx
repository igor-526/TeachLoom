"use client";

import { Alert, App, Button, Flex, Form, Input, Modal, Select, TimePicker } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { useState } from "react";
import { formatStudentName } from "@/lib/studentName";
import type {
  CalendarEventFormErrors,
  CalendarEventFormValues,
} from "@/types/ui/schedule";
import { checkCalendarEventForm } from "../services/calendarEvents";
import { resolveScheduleErrorMessage } from "../services/calendarWorkspaces";
import type { ScheduleParticipants } from "../services/participants";
import { formatFullDate } from "../services/scheduleWeek";

const TIME_FORMAT = "HH:mm";
const MINUTE_STEP = 5;

const EMPTY_FORM: CalendarEventFormValues = {
  kind: "student",
  participantId: null,
  start: "",
  end: "",
};

type CalendarEventFormModalProps = {
  /** Дата колонки, под которой нажата «+»; `null` — окно закрыто. */
  date: Date | null;
  participants: ScheduleParticipants;
  onClose: () => void;
  onCreated: () => void;
  /** Тело запроса из проверенных значений и дня колонки собирает сервис каждого экрана. */
  save: (values: CalendarEventFormValues, date: Date) => Promise<unknown>;
  /** Подпись поля дня: «Дата» в расписании, «День недели» в шаблоне. */
  dayLabel?: string;
  formatDay?: (date: Date) => string;
};

type CalendarEventFormBodyProps = Omit<CalendarEventFormModalProps, "date"> & {
  date: Date;
};

function toPickerValue(time: string): Dayjs | null {
  const [hours, minutes] = time.split(":").map(Number);
  if (!time || Number.isNaN(hours) || Number.isNaN(minutes)) {
    return null;
  }
  return dayjs().hour(hours).minute(minutes).second(0).millisecond(0);
}

function CalendarEventFormBody({
  date,
  participants,
  onClose,
  onCreated,
  save,
  dayLabel = "Дата",
  formatDay = formatFullDate,
}: CalendarEventFormBodyProps) {
  const { message } = App.useApp();
  const [values, setValues] = useState<CalendarEventFormValues>(EMPTY_FORM);
  const [errors, setErrors] = useState<CalendarEventFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const options = [
    ...participants.groups.map((group) => ({
      value: `group:${group.id}`,
      label: `Г: ${group.name}`,
      kind: "group" as const,
      participantId: group.id,
    })),
    ...participants.students.map((student) => ({
      value: `student:${student.id}`,
      label: `У: ${formatStudentName(student).replace(/\.$/, "")}`,
      kind: "student" as const,
      participantId: student.id,
    })),
  ];

  const handleSubmit = async () => {
    const check = checkCalendarEventForm(values);
    if (!check.ok) {
      setErrors(check.errors);
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      await save(check.values, date);
      message.success("Занятие создано");
      onCreated();
    } catch (err: unknown) {
      setSubmitError(resolveScheduleErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Form layout="vertical" onFinish={() => void handleSubmit()}>
      {submitError ? (
        <Alert type="error" showIcon title={submitError} style={{ marginBottom: 16 }} />
      ) : null}

      <Form.Item label={dayLabel} htmlFor="event-form-date">
        <Input id="event-form-date" readOnly value={formatDay(date)} />
      </Form.Item>

      <Form.Item
        label="Ученик или группа"
        htmlFor="event-form-participant"
        required
        validateStatus={errors.participantId ? "error" : undefined}
        help={errors.participantId}
      >
        <Select
          id="event-form-participant"
          showSearch={{ optionFilterProp: "label" }}
          placeholder="Поиск ученика или группы"
          value={values.participantId ? `${values.kind}:${values.participantId}` : undefined}
          options={options}
          onSelect={(_, { kind, participantId }) => {
            setValues((prev) => ({ ...prev, kind, participantId }));
            setErrors((prev) => ({ ...prev, participantId: undefined }));
          }}
        />
      </Form.Item>

      <Flex gap={16}>
        <Form.Item
          label="Начало"
          htmlFor="event-form-start"
          required
          style={{ flex: 1 }}
          validateStatus={errors.start ? "error" : undefined}
          help={errors.start}
        >
          <TimePicker
            id="event-form-start"
            format={TIME_FORMAT}
            minuteStep={MINUTE_STEP}
            needConfirm={false}
            style={{ width: "100%" }}
            value={toPickerValue(values.start)}
            onChange={(value) => {
              setValues((prev) => ({
                ...prev,
                start: value?.format(TIME_FORMAT) ?? "",
                end: value?.add(1, "hour").format(TIME_FORMAT) ?? prev.end,
              }));
              setErrors((prev) => ({ ...prev, start: undefined, end: undefined }));
            }}
          />
        </Form.Item>
        <Form.Item
          label="Окончание"
          htmlFor="event-form-end"
          required
          style={{ flex: 1 }}
          validateStatus={errors.end ? "error" : undefined}
          help={errors.end}
        >
          <TimePicker
            id="event-form-end"
            format={TIME_FORMAT}
            minuteStep={MINUTE_STEP}
            needConfirm={false}
            style={{ width: "100%" }}
            value={toPickerValue(values.end)}
            onChange={(value) => {
              setValues((prev) => ({ ...prev, end: value?.format(TIME_FORMAT) ?? "" }));
              setErrors((prev) => ({ ...prev, end: undefined }));
            }}
          />
        </Form.Item>
      </Flex>

      <Flex justify="end" gap={8}>
        <Button onClick={onClose} disabled={submitting}>
          Отмена
        </Button>
        <Button type="primary" htmlType="submit" loading={submitting}>
          Создать
        </Button>
      </Flex>
    </Form>
  );
}

export function CalendarEventFormModal({
  date,
  participants,
  onClose,
  onCreated,
  save,
  dayLabel,
  formatDay,
}: CalendarEventFormModalProps) {
  const [lastDate, setLastDate] = useState(date);
  const [sessionKey, setSessionKey] = useState(0);

  if (date !== lastDate) {
    setLastDate(date);
    if (date) {
      setSessionKey((prev) => prev + 1);
    }
  }

  return (
    <Modal
      open={date !== null}
      title="Новое занятие"
      onCancel={onClose}
      footer={null}
      destroyOnHidden
    >
      {date ? (
        <CalendarEventFormBody
          key={sessionKey}
          date={date}
          participants={participants}
          onClose={onClose}
          onCreated={onCreated}
          save={save}
          dayLabel={dayLabel}
          formatDay={formatDay}
        />
      ) : null}
    </Modal>
  );
}
