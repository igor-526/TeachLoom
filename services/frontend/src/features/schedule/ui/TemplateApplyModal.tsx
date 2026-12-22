"use client";

import { Alert, Button, Flex, Form, Input, InputNumber, Modal, Select } from "antd";
import { useState } from "react";
import type {
  CalendarTemplateApplyRequestDto,
  CalendarTemplateApplyResponseDto,
} from "@/types/api/calendarTemplates";
import type { CalendarWorkspaceCardDto } from "@/types/api/calendarWorkspaces";
import type { TemplateApplyFormErrors } from "@/types/ui/scheduleTemplates";
import { TEMPLATE_WEEKS_MAX, validateTemplateApplyForm } from "../services/calendarTemplates";
import { resolveScheduleErrorMessage } from "../services/calendarWorkspaces";
import { WeekSwitcher } from "./WeekSwitcher";

export const APPLY_RULE_TEXT =
  "Недели, где уже есть хотя бы одно занятие, пропускаются целиком. Цикл начинается " +
  "с недели 1 шаблона, пропуски его не сдвигают. Полностью очищенная неделя снова " +
  "считается пустой и будет заполнена.";

type TemplateApplyModalProps = {
  open: boolean;
  templateName: string;
  workspaces: CalendarWorkspaceCardDto[];
  /** Исходный воркспейс расписания, иначе основной; `null` — список ещё не загружен. */
  defaultWorkspaceId: string | null;
  defaultMonday: Date;
  defaultWeeksCount: number;
  timezone: string;
  onClose: () => void;
  onApplied: (result: CalendarTemplateApplyResponseDto) => void;
  apply: (payload: CalendarTemplateApplyRequestDto) => Promise<CalendarTemplateApplyResponseDto>;
};

type TemplateApplyBodyProps = Omit<TemplateApplyModalProps, "open" | "templateName">;

function TemplateApplyBody({
  workspaces,
  defaultWorkspaceId,
  defaultMonday,
  defaultWeeksCount,
  timezone,
  onClose,
  onApplied,
  apply,
}: TemplateApplyBodyProps) {
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [monday, setMonday] = useState(defaultMonday);
  const [weeksCount, setWeeksCount] = useState<number | null>(defaultWeeksCount);
  const [errors, setErrors] = useState<TemplateApplyFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const selectedWorkspaceId = workspaceId ?? defaultWorkspaceId;

  const handleSubmit = async () => {
    const validation = validateTemplateApplyForm(
      { workspaceId: selectedWorkspaceId, monday, weeksCount },
      timezone,
    );
    if (!validation.ok) {
      setErrors(validation.errors);
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      onApplied(await apply(validation.payload));
    } catch (err: unknown) {
      setSubmitError(resolveScheduleErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Form layout="vertical" onFinish={() => void handleSubmit()}>
      {submitError ? (
        <Alert
          type="error"
          showIcon
          title={submitError}
          description="Занятия не созданы"
          style={{ marginBottom: 16 }}
        />
      ) : null}
      <Form.Item
        label="Воркспейс"
        htmlFor="template-apply-workspace"
        required
        validateStatus={errors.workspaceId ? "error" : undefined}
        help={errors.workspaceId}
      >
        <Select
          id="template-apply-workspace"
          value={selectedWorkspaceId ?? undefined}
          options={workspaces.map(({ id, name }) => ({ value: id, label: name }))}
          onChange={(value: string) => {
            setWorkspaceId(value);
            setErrors((prev) => ({ ...prev, workspaceId: undefined }));
          }}
        />
      </Form.Item>
      <Form.Item label="Первая неделя" required>
        <WeekSwitcher monday={monday} onChange={setMonday} />
      </Form.Item>
      <Flex gap={16}>
        <Form.Item
          label="Число недель"
          htmlFor="template-apply-weeks"
          required
          style={{ flex: 1 }}
          validateStatus={errors.weeksCount ? "error" : undefined}
          help={errors.weeksCount}
        >
          <InputNumber
            id="template-apply-weeks"
            min={1}
            max={TEMPLATE_WEEKS_MAX}
            precision={0}
            style={{ width: "100%" }}
            value={weeksCount}
            onChange={(value) => {
              setWeeksCount(value);
              setErrors((prev) => ({ ...prev, weeksCount: undefined }));
            }}
          />
        </Form.Item>
        <Form.Item label="Часовой пояс" htmlFor="template-apply-timezone" style={{ flex: 1 }}>
          <Input id="template-apply-timezone" readOnly value={timezone} />
        </Form.Item>
      </Flex>
      <Alert type="info" showIcon title={APPLY_RULE_TEXT} style={{ marginBottom: 16 }} />
      <Flex justify="end" gap={8}>
        <Button onClick={onClose} disabled={submitting}>
          Отмена
        </Button>
        <Button type="primary" htmlType="submit" loading={submitting}>
          Применить
        </Button>
      </Flex>
    </Form>
  );
}

/** Единственный шаг подтверждения применения: до «Применить» запрос не уходит. */
export function TemplateApplyModal({ open, templateName, ...body }: TemplateApplyModalProps) {
  const [lastOpen, setLastOpen] = useState(open);
  const [sessionKey, setSessionKey] = useState(0);

  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) {
      setSessionKey((prev) => prev + 1);
    }
  }

  return (
    <Modal
      open={open}
      title={`Применить шаблон «${templateName}»`}
      onCancel={body.onClose}
      footer={null}
      width={560}
      destroyOnHidden
    >
      {open ? <TemplateApplyBody key={sessionKey} {...body} /> : null}
    </Modal>
  );
}
