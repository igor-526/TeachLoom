"use client";

import { Alert, App, Button, Flex, Form, Modal } from "antd";
import { useState } from "react";
import type {
  CalendarEventFormErrors,
  CalendarEventFormValues,
} from "@/types/ui/schedule";
import { checkCalendarEventForm } from "../services/calendarEvents";
import { resolveScheduleErrorMessage } from "../services/calendarWorkspaces";
import type { ScheduleParticipants } from "../services/participants";
import { formatFullDate } from "../services/scheduleWeek";
import { CalendarEventFields, EMPTY_EVENT_FORM } from "./CalendarEventFields";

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
  const [values, setValues] = useState<CalendarEventFormValues>(EMPTY_EVENT_FORM);
  const [errors, setErrors] = useState<CalendarEventFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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

      <CalendarEventFields
        dayLabel={dayLabel}
        day={formatDay(date)}
        participants={participants}
        values={values}
        errors={errors}
        setValues={setValues}
        setErrors={setErrors}
      />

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
