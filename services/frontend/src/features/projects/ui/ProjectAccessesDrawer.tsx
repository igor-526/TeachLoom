"use client";

import { CopyOutlined, DeleteOutlined } from "@ant-design/icons";
import {
  Alert,
  App,
  Button,
  Drawer,
  Space,
  Table,
  type TableColumnsType,
} from "antd";
import { useCallback, useMemo } from "react";
import type { ProjectAccessDto } from "@/types/api/projectAccess";
import { IconButton } from "@/ui";
import { copyTextToClipboard } from "../services/projectAccess";

type ProjectAccessesDrawerProps = {
  open: boolean;
  projectTitle?: string;
  accesses: ProjectAccessDto[];
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onReload: () => void;
  onDelete: (accessId: string) => Promise<void>;
};

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function formatDateTime(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  return DATE_TIME_FORMATTER.format(parsed);
}

export function ProjectAccessesDrawer({
  open,
  projectTitle,
  accesses,
  loading,
  error,
  onClose,
  onReload,
  onDelete,
}: ProjectAccessesDrawerProps) {
  const { message, modal } = App.useApp();

  const handleCopy = useCallback(
    async (url: string) => {
      const ok = await copyTextToClipboard(url);
      if (ok) {
        message.success("Ссылка скопирована");
      } else {
        message.error("Не удалось скопировать ссылку");
      }
    },
    [message],
  );

  const handleConfirmDelete = useCallback(
    (record: ProjectAccessDto) => {
      const label = record.name?.trim() ? `«${record.name.trim()}»` : "без названия";
      modal.confirm({
        title: "Удалить доступ?",
        content: `Ссылка ${label} перестанет работать сразу после удаления.`,
        okText: "Удалить",
        okButtonProps: { danger: true },
        cancelText: "Отмена",
        onOk: () => onDelete(record.id),
      });
    },
    [modal, onDelete],
  );

  const columns: TableColumnsType<ProjectAccessDto> = useMemo(
    () => [
      {
        title: "Наименование",
        dataIndex: "name",
        key: "name",
        render: (value: string | null) => (value?.trim() ? value : "—"),
      },
      {
        title: "Выдан",
        dataIndex: "created_at",
        key: "created_at",
        render: (value: string) => formatDateTime(value),
      },
      {
        title: "Действителен до",
        dataIndex: "expires_at",
        key: "expires_at",
        render: (value: string | null) =>
          value ? formatDateTime(value) : "Бессрочно",
      },
      {
        title: "Действия",
        key: "actions",
        width: 110,
        render: (_: unknown, record: ProjectAccessDto) => (
          <Space size="small">
            <IconButton
              tooltip="Скопировать ссылку"
              icon={<CopyOutlined />}
              type="default"
              onClick={() => void handleCopy(record.url)}
            />
            <IconButton
              tooltip="Удалить"
              icon={<DeleteOutlined />}
              danger
              onClick={() => handleConfirmDelete(record)}
            />
          </Space>
        ),
      },
    ],
    [handleConfirmDelete, handleCopy],
  );

  return (
    <Drawer
      open={open}
      placement="right"
      size="50%"
      destroyOnHidden
      onClose={onClose}
      title={projectTitle ? `Доступы: ${projectTitle}` : "Доступы"}
    >
      {error ? (
        <Alert
          type="error"
          showIcon
          title={error}
          action={
            <Button size="small" onClick={onReload}>
              Повторить
            </Button>
          }
        />
      ) : (
        <Table<ProjectAccessDto>
          rowKey="id"
          columns={columns}
          dataSource={accesses}
          loading={loading}
          pagination={false}
          locale={{ emptyText: "Активных доступов нет" }}
        />
      )}
    </Drawer>
  );
}
