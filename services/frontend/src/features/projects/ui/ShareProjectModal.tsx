"use client";

import { CheckOutlined, CopyOutlined } from "@ant-design/icons";
import {
  Alert,
  App,
  Button,
  Flex,
  Form,
  Input,
  InputNumber,
  Modal,
  Space,
  Typography,
} from "antd";
import { useState } from "react";
import type {
  CreateProjectAccessRequestDto,
  ProjectAccessDto,
} from "@/types/api/projectAccess";
import { copyTextToClipboard } from "../services/projectAccess";
import { resolveProjectsErrorMessage } from "../services/projects";

type ShareProjectModalProps = {
  open: boolean;
  projectTitle: string;
  onClose: () => void;
  onCreateAccess: (
    payload: CreateProjectAccessRequestDto,
  ) => Promise<ProjectAccessDto>;
};

const DURATION_PRESETS: ReadonlyArray<{
  label: string;
  hours: number | null;
}> = [
  { label: "2 часа", hours: 2 },
  { label: "сутки", hours: 24 },
  { label: "2 суток", hours: 48 },
  { label: "неделя", hours: 168 },
  { label: "2 недели", hours: 336 },
  { label: "месяц", hours: 720 },
  { label: "навсегда", hours: null },
];

type ShareModalBodyProps = {
  onClose: () => void;
  onCreateAccess: (
    payload: CreateProjectAccessRequestDto,
  ) => Promise<ProjectAccessDto>;
};

function ShareModalBody({ onClose, onCreateAccess }: ShareModalBodyProps) {
  const { message } = App.useApp();
  const [name, setName] = useState("");
  const [durationHours, setDurationHours] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdAccess, setCreatedAccess] = useState<ProjectAccessDto | null>(
    null,
  );
  const [copied, setCopied] = useState(false);

  const handleSubmit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const trimmed = name.trim();
      const created = await onCreateAccess({
        name: trimmed ? trimmed : null,
        duration_hours: durationHours,
      });
      setCreatedAccess(created);
    } catch (err: unknown) {
      setError(resolveProjectsErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopy = async () => {
    if (!createdAccess) {
      return;
    }
    const ok = await copyTextToClipboard(createdAccess.url);
    if (ok) {
      setCopied(true);
      message.success("Ссылка скопирована");
    } else {
      message.error("Не удалось скопировать ссылку");
    }
  };

  if (createdAccess) {
    return (
      <Flex vertical gap={16}>
        <Typography.Text>
          Ссылка доступа создана. Передайте её ученику:
        </Typography.Text>
        <Space.Compact style={{ width: "100%" }}>
          <Input
            readOnly
            aria-label="Ссылка для доступа"
            value={createdAccess.url}
          />
          <Button
            type="primary"
            icon={copied ? <CheckOutlined /> : <CopyOutlined />}
            onClick={() => void handleCopy()}
          >
            Скопировать
          </Button>
        </Space.Compact>
        <Flex justify="end">
          <Button onClick={onClose}>Закрыть</Button>
        </Flex>
      </Flex>
    );
  }

  return (
    <Form layout="vertical" onFinish={() => void handleSubmit()}>
      {error ? (
        <Alert
          type="error"
          showIcon
          title={error}
          style={{ marginBottom: 16 }}
        />
      ) : null}

      <Form.Item label="Наименование" htmlFor="share-access-name">
        <Input
          id="share-access-name"
          placeholder="Например, группа 10А (необязательно)"
          maxLength={255}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </Form.Item>

      <Form.Item
        label="Длительность (часов)"
        htmlFor="share-access-duration"
        extra="Оставьте пустым для бессрочного доступа"
      >
        <InputNumber
          id="share-access-duration"
          style={{ width: "100%" }}
          min={1}
          max={87600}
          precision={0}
          placeholder="Бессрочно"
          value={durationHours}
          onChange={(value) =>
            setDurationHours(typeof value === "number" ? value : null)
          }
        />
      </Form.Item>

      <Flex wrap gap={8} style={{ marginBottom: 20 }}>
        {DURATION_PRESETS.map((preset) => (
          <Button
            key={preset.label}
            size="small"
            type={durationHours === preset.hours ? "primary" : "default"}
            onClick={() => setDurationHours(preset.hours)}
          >
            {preset.label}
          </Button>
        ))}
      </Flex>

      <Flex justify="end" gap={8}>
        <Button onClick={onClose} disabled={submitting}>
          Отмена
        </Button>
        <Button type="primary" htmlType="submit" loading={submitting}>
          Поделиться
        </Button>
      </Flex>
    </Form>
  );
}

export function ShareProjectModal({
  open,
  projectTitle,
  onClose,
  onCreateAccess,
}: ShareProjectModalProps) {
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
      title={projectTitle ? `Поделиться: ${projectTitle}` : "Поделиться"}
      onCancel={onClose}
      footer={null}
      destroyOnHidden
    >
      <ShareModalBody
        key={sessionKey}
        onClose={onClose}
        onCreateAccess={onCreateAccess}
      />
    </Modal>
  );
}
