"use client";

import { Alert, App, Button, Flex, Form, Input, Modal } from "antd";
import { useState } from "react";
import type {
  CalendarWorkspaceCardDto,
  CalendarWorkspaceWriteRequestDto,
} from "@/types/api/calendarWorkspaces";
import type { WorkspaceFormErrors, WorkspaceModalState } from "@/types/ui/schedule";
import {
  WORKSPACE_NAME_MAX_LENGTH,
  resolveScheduleErrorMessage,
  validateWorkspaceForm,
} from "../services/calendarWorkspaces";

type WorkspaceFormModalProps = {
  state: WorkspaceModalState | null;
  onClose: () => void;
  onSaved: (workspace: CalendarWorkspaceCardDto, mode: WorkspaceModalState["mode"]) => void;
  save: (payload: CalendarWorkspaceWriteRequestDto) => Promise<CalendarWorkspaceCardDto>;
};

type WorkspaceFormBodyProps = Omit<WorkspaceFormModalProps, "state"> & {
  state: WorkspaceModalState;
};

function WorkspaceFormBody({ state, onClose, onSaved, save }: WorkspaceFormBodyProps) {
  const { message } = App.useApp();
  const [name, setName] = useState(state.mode === "edit" ? state.workspace.name : "");
  const [errors, setErrors] = useState<WorkspaceFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    const validation = validateWorkspaceForm({ name });
    if (!validation.ok) {
      setErrors(validation.errors);
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const saved = await save(validation.values);
      message.success(
        `Воркспейс «${saved.name}» ${state.mode === "edit" ? "сохранён" : "создан"}`,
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
        htmlFor="workspace-form-name"
        required
        validateStatus={errors.name ? "error" : undefined}
        help={errors.name}
      >
        <Input
          id="workspace-form-name"
          autoFocus
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setErrors({});
          }}
          showCount={{
            formatter: ({ count }) => `${count} / ${WORKSPACE_NAME_MAX_LENGTH}`,
          }}
        />
      </Form.Item>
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

/** Одно окно для создания и переименования воркспейса. */
export function WorkspaceFormModal({ state, onClose, onSaved, save }: WorkspaceFormModalProps) {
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
      title={state?.mode === "edit" ? "Воркспейс" : "Новый воркспейс"}
      onCancel={onClose}
      footer={null}
      destroyOnHidden
    >
      {state ? (
        <WorkspaceFormBody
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
