"use client";

import { Alert, Button, Flex, Form, Input, Modal } from "antd";
import { useState } from "react";
import type {
  FolderFormErrors,
  FolderFormValues,
} from "@/types/ui/projectsTable";
import {
  FOLDER_DESCRIPTION_MAX_LENGTH,
  FOLDER_NAME_MAX_LENGTH,
  validateFolderForm,
} from "../services/folders";
import { resolveProjectsErrorMessage } from "../services/projects";

export type FolderFormMode = "create" | "rename";

type FolderFormModalProps = {
  open: boolean;
  mode: FolderFormMode;
  initialValues: FolderFormValues;
  onClose: () => void;
  onSubmit: (values: FolderFormValues) => Promise<void>;
};

type FolderFormBodyProps = Omit<FolderFormModalProps, "open">;

function FolderFormBody({
  mode,
  initialValues,
  onClose,
  onSubmit,
}: FolderFormBodyProps) {
  const [values, setValues] = useState<FolderFormValues>(initialValues);
  const [errors, setErrors] = useState<FolderFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const change = (field: keyof FolderFormValues, value: string) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const handleSubmit = async () => {
    const validation = validateFolderForm(values);
    if (!validation.ok) {
      setErrors(validation.errors);
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      await onSubmit(validation.values);
    } catch (err: unknown) {
      setSubmitError(resolveProjectsErrorMessage(err));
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
          style={{ marginBottom: 16 }}
        />
      ) : null}

      <Form.Item
        label="Наименование"
        htmlFor="folder-form-name"
        required
        validateStatus={errors.name ? "error" : undefined}
        help={errors.name}
      >
        <Input
          id="folder-form-name"
          autoFocus
          value={values.name}
          onChange={(event) => change("name", event.target.value)}
          showCount={{ formatter: ({ count }) => `${count} / ${FOLDER_NAME_MAX_LENGTH}` }}
        />
      </Form.Item>

      <Form.Item
        label="Описание"
        htmlFor="folder-form-description"
        validateStatus={errors.description ? "error" : undefined}
        help={errors.description}
      >
        <Input.TextArea
          id="folder-form-description"
          autoSize={{ minRows: 2, maxRows: 6 }}
          value={values.description}
          onChange={(event) => change("description", event.target.value)}
          showCount={{
            formatter: ({ count }) => `${count} / ${FOLDER_DESCRIPTION_MAX_LENGTH}`,
          }}
        />
      </Form.Item>

      <Flex justify="end" gap={8}>
        <Button onClick={onClose} disabled={submitting}>
          Отмена
        </Button>
        <Button type="primary" htmlType="submit" loading={submitting}>
          {mode === "create" ? "Создать" : "Сохранить"}
        </Button>
      </Flex>
    </Form>
  );
}

export function FolderFormModal({
  open,
  mode,
  initialValues,
  onClose,
  onSubmit,
}: FolderFormModalProps) {
  const [wasOpen, setWasOpen] = useState(open);
  const [sessionKey, setSessionKey] = useState(0);

  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setSessionKey((prev) => prev + 1);
    }
  }

  return (
    <Modal
      open={open}
      title={mode === "create" ? "Новая папка" : "Переименовать папку"}
      onCancel={onClose}
      footer={null}
      destroyOnHidden
    >
      <FolderFormBody
        key={sessionKey}
        mode={mode}
        initialValues={initialValues}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    </Modal>
  );
}
