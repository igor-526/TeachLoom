"use client";

import {
  BarChartOutlined,
  CopyOutlined,
  StopOutlined,
} from "@ant-design/icons";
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
import { formatDateTime } from "@/lib/date";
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
  onRevoke: (accessId: string) => Promise<void>;
  onOpenStatistics: () => void;
};

export function ProjectAccessesDrawer({
  open,
  projectTitle,
  accesses,
  loading,
  error,
  onClose,
  onReload,
  onRevoke,
  onOpenStatistics,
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

  const handleConfirmRevoke = useCallback(
    (record: ProjectAccessDto) => {
      const label = record.name?.trim() ? `«${record.name.trim()}»` : "без названия";
      modal.confirm({
        title: "Отозвать доступ?",
        // Решение проверки доступа кэшируется в nginx до 5 минут.
        content: `Ссылка ${label} перестанет открываться в течение 5 минут. История посещений сохранится.`,
        okText: "Отозвать доступ",
        okButtonProps: { danger: true },
        cancelText: "Отмена",
        onOk: () => onRevoke(record.id),
      });
    },
    [modal, onRevoke],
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
              tooltip="Отозвать доступ"
              icon={<StopOutlined />}
              danger
              onClick={() => handleConfirmRevoke(record)}
            />
          </Space>
        ),
      },
    ],
    [handleConfirmRevoke, handleCopy],
  );

  return (
    <Drawer
      open={open}
      placement="right"
      size="50%"
      destroyOnHidden
      onClose={onClose}
      title={projectTitle ? `Доступы: ${projectTitle}` : "Доступы"}
      extra={
        <Button icon={<BarChartOutlined />} onClick={onOpenStatistics}>
          Статистика
        </Button>
      }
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
