"use client";

import { KeyOutlined, ShareAltOutlined } from "@ant-design/icons";
import { Space, Table, Typography, type TableColumnsType } from "antd";
import type { ProjectCardDto } from "@/types/api/projects";
import { IconButton } from "@/ui";

type ProjectsTableProps = {
  projects: ProjectCardDto[];
  loading: boolean;
  onSelectProject: (project: ProjectCardDto) => void;
};

const COLUMNS: TableColumnsType<ProjectCardDto> = [
  {
    title: "Наименование",
    dataIndex: "name",
    key: "name",
    width: "28%",
    render: (value: string, record) => (
      <Typography.Link
        href="#"
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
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
    render: () => (
      <Space size="small" onClick={(event) => event.stopPropagation()}>
        <IconButton
          tooltip="Доступы"
          icon={<KeyOutlined />}
          type="default"
          onClick={(event) => event.stopPropagation()}
        />
        <IconButton
          tooltip="Поделиться"
          icon={<ShareAltOutlined />}
          type="primary"
          onClick={(event) => event.stopPropagation()}
        />
      </Space>
    ),
  },
];

export function ProjectsTable({
  projects,
  loading,
  onSelectProject,
}: ProjectsTableProps) {
  return (
    <Table<ProjectCardDto>
      rowKey="project_name"
      columns={COLUMNS}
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
