"use client";

import { KeyOutlined, ShareAltOutlined } from "@ant-design/icons";
import { Space, Table, Typography, type TableColumnsType } from "antd";
import { useMemo, type MouseEvent } from "react";
import type { ProjectCardDto } from "@/types/api/projects";
import { IconButton } from "@/ui";

type ProjectsTableProps = {
  projects: ProjectCardDto[];
  loading: boolean;
  onSelectProject: (project: ProjectCardDto) => void;
  onOpenProject: (project: ProjectCardDto) => void;
  onOpenAccesses: (project: ProjectCardDto) => void;
  onShareProject: (project: ProjectCardDto) => void;
};

function isPlainLeftClick(event: MouseEvent<HTMLElement>): boolean {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

export function ProjectsTable({
  projects,
  loading,
  onSelectProject,
  onOpenProject,
  onOpenAccesses,
  onShareProject,
}: ProjectsTableProps) {
  const columns: TableColumnsType<ProjectCardDto> = useMemo(
    () => [
      {
        title: "Наименование",
        dataIndex: "name",
        key: "name",
        width: "28%",
        render: (value: string, record) => (
          <Typography.Link
            href={record.presentation_url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(event) => {
              event.stopPropagation();
              if (!isPlainLeftClick(event)) {
                return;
              }
              event.preventDefault();
              onOpenProject(record);
            }}
          >
            {value.trim() ? value : record.project_name}
          </Typography.Link>
        ),
      },
      {
        title: "Описание",
        dataIndex: "description",
        key: "description",
        render: (value: string) => (value.trim() ? value : "—"),
      },
      {
        title: "Действия",
        key: "actions",
        width: 120,
        onCell: () => ({
          onClick: (event) => {
            event.stopPropagation();
          },
        }),
        render: (_: unknown, record) => (
          <Space size="small" onClick={(event) => event.stopPropagation()}>
            <IconButton
              tooltip="Доступы"
              icon={<KeyOutlined />}
              type="default"
              onClick={(event) => {
                event.stopPropagation();
                onOpenAccesses(record);
              }}
            />
            <IconButton
              tooltip="Поделиться"
              icon={<ShareAltOutlined />}
              type="primary"
              onClick={(event) => {
                event.stopPropagation();
                onShareProject(record);
              }}
            />
          </Space>
        ),
      },
    ],
    [onOpenAccesses, onOpenProject, onShareProject],
  );

  return (
    <Table<ProjectCardDto>
      rowKey="project_name"
      columns={columns}
      dataSource={projects}
      loading={loading}
      pagination={false}
      scroll={{ y: "100%" }}
      onRow={(record) => ({
        onClick: () => onSelectProject(record),
        style: { cursor: "pointer" },
      })}
    />
  );
}
