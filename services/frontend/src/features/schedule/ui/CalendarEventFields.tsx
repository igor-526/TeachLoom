"use client";

import { Flex, Form, Input, Select, TimePicker } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import type { Dispatch, SetStateAction } from "react";
import { formatStudentName } from "@/lib/studentName";
import type { CalendarEventFormErrors, CalendarEventFormValues } from "@/types/ui/schedule";
import type { ScheduleParticipants } from "../services/participants";

const TIME_FORMAT = "HH:mm";
const MINUTE_STEP = 5;

export const EMPTY_EVENT_FORM: CalendarEventFormValues = {
  kind: "student",
  participantId: null,
  start: "",
  end: "",
};

function toPickerValue(time: string): Dayjs | null {
  const [hours, minutes] = time.split(":").map(Number);
  if (!time || Number.isNaN(hours) || Number.isNaN(minutes)) {
    return null;
  }
  return dayjs().hour(hours).minute(minutes).second(0).millisecond(0);
}

type CalendarEventFieldsProps = {
  dayLabel: string;
  day: string;
  participants: ScheduleParticipants;
  values: CalendarEventFormValues;
  errors: CalendarEventFormErrors;
  setValues: Dispatch<SetStateAction<CalendarEventFormValues>>;
  setErrors: Dispatch<SetStateAction<CalendarEventFormErrors>>;
};

export function CalendarEventFields({
  dayLabel, day, participants, values, errors, setValues, setErrors,
}: CalendarEventFieldsProps) {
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

  return (
    <>
      <Form.Item label={dayLabel} htmlFor="event-form-date">
        <Input id="event-form-date" readOnly value={day} />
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
    </>
  );
}
