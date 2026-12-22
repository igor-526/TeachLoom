"use client";

import { PlusOutlined } from "@ant-design/icons";
import { Alert, Button, Card, Empty, Flex, Spin, Typography } from "antd";
import { IconButton } from "@/ui";
import { useCalendarStatuses } from "../hooks/useCalendarStatuses";
import { StatusList } from "./StatusList";
import { StatusModal } from "./StatusModal";
import "./settings.css";

export function SettingsScreen() {
  const { settings, error, retry, editing, setEditing, saving, submit, reordering, move } = useCalendarStatuses();

  if (error) {
    return <Alert type="error" showIcon title={error} action={<Button onClick={retry}>Повторить</Button>} />;
  }
  if (!settings) return <Spin />;

  return (
    <Card className="status-settings" title={
      <Flex align="center" gap="small">
        <Typography.Title level={4} style={{ margin: 0 }}>
          {settings.name ?? "Статусы занятий в календаре"}
        </Typography.Title>
        <IconButton tooltip="Добавить статус" icon={<PlusOutlined />} onClick={() => setEditing(null)} />
      </Flex>
    }>
      {settings.statuses.length === 0 && (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Статусов пока нет" />
      )}
      <StatusList settings={settings} reordering={reordering} move={move} onOpen={setEditing} />
      {editing !== undefined && (
        <StatusModal
          status={editing}
          palette={settings.palette}
          saving={saving}
          onClose={() => setEditing(undefined)}
          onSubmit={submit}
        />
      )}
    </Card>
  );
}
