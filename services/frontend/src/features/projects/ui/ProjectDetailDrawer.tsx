"use client";

import {
  Alert,
  Button,
  Card,
  Descriptions,
  Drawer,
  Empty,
  Flex,
  Spin,
  Typography,
  type DescriptionsProps,
} from "antd";
import type { ReactNode } from "react";
import { formatDateTime } from "@/lib/date";
import type { ProjectChangeDto, ProjectDetailDto } from "@/types/api/projects";
import { PROJECT_LANGUAGE_LABELS } from "../services/projects";

type ProjectDetailDrawerProps = {
  open: boolean;
  initialTitle?: string;
  project: ProjectDetailDto | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onReload: () => void;
};

const KNOWN_PROJECT_KEYS = new Set([
  "project_name",
  "presentation_url",
  "language",
  "name",
  "description",
  "created_at",
  "updated_at",
  "changes",
]);

const KNOWN_CHANGE_KEYS = new Set(["dt", "description"]);

function formatExtraValue(value: unknown): ReactNode {
  if (value === null || value === undefined) {
    return "—";
  }
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return String(value);
  }
  return (
    <pre
      style={{
        margin: 0,
        whiteSpace: "pre-wrap",
        wordBreak: "break-word",
        fontSize: 12,
      }}
    >
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

function toExtraItems(
  record: Record<string, unknown>,
  excludedKeys: Set<string>,
): NonNullable<DescriptionsProps["items"]> {
  return Object.entries(record)
    .filter(([key]) => !excludedKeys.has(key))
    .map(([key, value]) => ({
      key,
      label: key,
      children: formatExtraValue(value),
    }));
}

function ChangeItemCard({
  change,
  index,
}: {
  change: ProjectChangeDto;
  index: number;
}) {
  const extraItems = toExtraItems(change, KNOWN_CHANGE_KEYS);

  return (
    <Card
      size="small"
      title={formatDateTime(change.dt)}
      data-testid={`project-change-${index}`}
    >
      <Flex vertical gap={8}>
        <Typography.Paragraph style={{ margin: 0 }}>
          {change.description.trim() ? change.description : "—"}
        </Typography.Paragraph>
        {extraItems.length > 0 ? (
          <Descriptions
            bordered
            column={1}
            size="small"
            items={extraItems}
          />
        ) : null}
      </Flex>
    </Card>
  );
}

export function ProjectDetailDrawer({
  open,
  initialTitle,
  project,
  loading,
  error,
  onClose,
  onReload,
}: ProjectDetailDrawerProps) {
  const mainItems: DescriptionsProps["items"] = project
    ? [
        {
          key: "project_name",
          label: "Идентификатор (папка)",
          children: project.project_name,
        },
        {
          key: "language",
          label: "Язык",
          children: PROJECT_LANGUAGE_LABELS[project.language],
        },
        {
          key: "name",
          label: "Наименование",
          children: project.name,
        },
        {
          key: "description",
          label: "Описание",
          children: project.description.trim() ? project.description : "—",
        },
        {
          key: "created_at",
          label: "Создан",
          children: formatDateTime(project.created_at),
        },
        {
          key: "updated_at",
          label: "Обновлён",
          children: formatDateTime(project.updated_at),
        },
      ]
    : [];

  const extraItems = project ? toExtraItems(project, KNOWN_PROJECT_KEYS) : [];

  return (
    <Drawer
      open={open}
      placement="right"
      size="50%"
      destroyOnHidden
      onClose={onClose}
      title={project?.name || initialTitle || "Карточка проекта"}
    >
      {loading ? (
        <div
          data-testid="project-detail-loading"
          style={{ display: "flex", justifyContent: "center", padding: "48px 0" }}
        >
          <Spin />
        </div>
      ) : error ? (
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
      ) : project ? (
        <Flex vertical gap={24}>
          <Descriptions bordered column={1} size="small" items={mainItems} />

          {extraItems.length > 0 ? (
            <section aria-label="Дополнительные поля">
              <Typography.Title level={5} style={{ marginTop: 0 }}>
                Дополнительные поля
              </Typography.Title>
              <Descriptions
                bordered
                column={1}
                size="small"
                items={extraItems}
              />
            </section>
          ) : null}

          <section aria-label="История изменений">
            <Typography.Title level={5} style={{ marginTop: 0 }}>
              История изменений
            </Typography.Title>
            {project.changes.length === 0 ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="История изменений пуста"
              />
            ) : (
              <Flex vertical gap={12}>
                {project.changes.map((change, index) => (
                  <ChangeItemCard
                    key={`${change.dt}-${index}`}
                    change={change}
                    index={index}
                  />
                ))}
              </Flex>
            )}
          </section>
        </Flex>
      ) : null}
    </Drawer>
  );
}
