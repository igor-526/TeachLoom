"use client";

import { Alert, App, Button, Flex, Form, Input, InputNumber, Modal } from "antd";
import { useState } from "react";
import type { CalendarTemplateCardDto } from "@/types/api/calendarTemplates";
import type { TemplateFormErrors, TemplateModalState } from "@/types/ui/scheduleTemplates";
import {
  TEMPLATE_NAME_MAX_LENGTH,
  TEMPLATE_WEEKS_MAX,
  validateTemplateForm,
  type TemplateWritePayload,
} from "../services/calendarTemplates";
import { resolveScheduleErrorMessage } from "../services/calendarWorkspaces";

type TemplateFormModalProps = {
  state: TemplateModalState | null;
  onClose: () => void;
  onSaved: (template: CalendarTemplateCardDto, mode: TemplateModalState["mode"]) => void;
  save: (payload: TemplateWritePayload) => Promise<CalendarTemplateCardDto>;
};

type TemplateFormBodyProps = Omit<TemplateFormModalProps, "state"> & {
  state: TemplateModalState;
};

function TemplateFormBody({ state, onClose, onSaved, save }: TemplateFormBodyProps) {
  const { message } = App.useApp();
  const [name, setName] = useState(state.mode === "edit" ? state.template.name : "");
  const [weeksCount, setWeeksCount] = useState<number | null>(1);
  const [errors, setErrors] = useState<TemplateFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    const validation = validateTemplateForm({ name, weeksCount }, state.mode);
    if (!validation.ok) {
      setErrors(validation.errors);
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const saved = await save(validation.payload);
      message.success(
        `Шаблон «${saved.name}» ${state.mode === "edit" ? "сохранён" : "создан"}`,
      );
      onSaved(saved, state.mode);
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
      <Form.Item
        label="Наименование"
        htmlFor="template-form-name"
        required
        validateStatus={errors.name ? "error" : undefined}
        help={errors.name}
      >
        <Input
          id="template-form-name"
          autoFocus
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setErrors((prev) => ({ ...prev, name: undefined }));
          }}
          showCount={{
            formatter: ({ count }) => `${count} / ${TEMPLATE_NAME_MAX_LENGTH}`,
          }}
        />
      </Form.Item>
      {state.mode === "create" ? (
        <Form.Item
          label="Число недель"
          htmlFor="template-form-weeks"
          required
          validateStatus={errors.weeksCount ? "error" : undefined}
          help={errors.weeksCount}
        >
          <InputNumber
            id="template-form-weeks"
            min={1}
            max={TEMPLATE_WEEKS_MAX}
            precision={0}
            value={weeksCount}
            onChange={(value) => {
              setWeeksCount(value);
              setErrors((prev) => ({ ...prev, weeksCount: undefined }));
            }}
          />
        </Form.Item>
      ) : null}
      <Flex justify="end" gap={8}>
        <Button onClick={onClose} disabled={submitting}>
          Отмена
        </Button>
        <Button type="primary" htmlType="submit" loading={submitting}>
          {state.mode === "edit" ? "Сохранить" : "Создать"}
        </Button>
      </Flex>
    </Form>
  );
}

/** Одно окно для создания (с числом недель) и переименования шаблона. */
export function TemplateFormModal({ state, onClose, onSaved, save }: TemplateFormModalProps) {
  const [lastState, setLastState] = useState(state);
  const [sessionKey, setSessionKey] = useState(0);

  if (state !== lastState) {
    setLastState(state);
    if (state) {
      setSessionKey((prev) => prev + 1);
    }
  }

  return (
    <Modal
      open={state !== null}
      title={state?.mode === "edit" ? "Шаблон" : "Новый шаблон"}
      onCancel={onClose}
      footer={null}
      destroyOnHidden
    >
      {state ? (
        <TemplateFormBody
          key={sessionKey}
          state={state}
          onClose={onClose}
          onSaved={onSaved}
          save={save}
        />
      ) : null}
    </Modal>
  );
}
