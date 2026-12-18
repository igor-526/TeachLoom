"use client";

import { KeyOutlined, ShareAltOutlined } from "@ant-design/icons";
import { Space, Table, Tooltip, Typography, type TableColumnsType } from "antd";
import { useMemo, type MouseEvent, type ReactNode } from "react";
import { truncateText } from "@/lib/text";
import type {
  ProjectCardDto,
  ProjectLanguage,
  ProjectSortBy,
  SortDir,
} from "@/types/api/projects";
import type { SortState } from "@/types/ui/sort";
import {
  EnumFilterPopover,
  IconButton,
  SortIndicator,
  TextFilterPopover,
} from "@/ui";
import {
  PROJECT_LANGUAGE_LABELS,
  PROJECT_LANGUAGE_OPTIONS,
} from "../services/projects";

const NAME_MAX_LENGTH = 50;
const DESCRIPTION_MAX_LENGTH = 90;

type ProjectsTableProps = {
  projects: ProjectCardDto[];
  loading: boolean;
  languages: ProjectLanguage[];
  nameFilter: string;
  descriptionFilter: string;
  sortBy: ProjectSortBy | null;
  sortDir: SortDir | null;
  onLanguagesChange: (values: ProjectLanguage[]) => void;
  onNameFilterChange: (value: string) => void;
  onDescriptionFilterChange: (value: string) => void;
  onSortCycle: (column: ProjectSortBy) => void;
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

function getSortState(
  sortBy: ProjectSortBy | null,
  sortDir: SortDir | null,
  column: ProjectSortBy,
): SortState {
  if (sortBy !== column) {
    return "none";
  }
  return sortDir ?? "none";
}

function ColumnHeader({
  title,
  controls,
}: {
  title: string;
  controls: ReactNode;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 6,
      }}
    >
      <span>{title}</span>
      <span
        style={{ display: "inline-flex", alignItems: "center", gap: 2 }}
        onClick={(event) => event.stopPropagation()}
      >
        {controls}
      </span>
    </div>
  );
}

export function ProjectsTable({
  projects,
  loading,
  languages,
  nameFilter,
  descriptionFilter,
  sortBy,
  sortDir,
  onLanguagesChange,
  onNameFilterChange,
  onDescriptionFilterChange,
  onSortCycle,
  onSelectProject,
  onOpenProject,
  onOpenAccesses,
  onShareProject,
}: ProjectsTableProps) {
  const languageOptions = useMemo(
    () => PROJECT_LANGUAGE_OPTIONS.map((item) => ({ ...item })),
    [],
  );

  const columns: TableColumnsType<ProjectCardDto> = useMemo(
    () => [
      {
        title: (
          <ColumnHeader
            title="Язык"
            controls={
              <>
                <SortIndicator
                  state={getSortState(sortBy, sortDir, "language")}
                  onCycle={() => onSortCycle("language")}
                  ariaLabel="Сортировать по языку"
                />
                <EnumFilterPopover
                  options={languageOptions}
                  value={languages}
                  onChange={(values) =>
                    onLanguagesChange(values as ProjectLanguage[])
                  }
                  ariaLabel="Фильтр по языку"
                />
              </>
            }
          />
        ),
        dataIndex: "language",
        key: "language",
        width: 110,
        render: (value: ProjectLanguage, record) => {
          const label = PROJECT_LANGUAGE_LABELS[value];
          return (
            <Tooltip title={label}>
              <span
                data-testid={`project-language-${record.project_name}`}
                style={{
                  display: "inline-block",
                  width: "100%",
                  minHeight: "1.2em",
                }}
                aria-label={value === "" ? label : undefined}
              >
                {value}
              </span>
            </Tooltip>
          );
        },
      },
      {
        title: (
          <ColumnHeader
            title="Наименование"
            controls={
              <>
                <SortIndicator
                  state={getSortState(sortBy, sortDir, "name")}
                  onCycle={() => onSortCycle("name")}
                  ariaLabel="Сортировать по наименованию"
                />
                <TextFilterPopover
                  value={nameFilter}
                  onChange={onNameFilterChange}
                  ariaLabel="Фильтр по наименованию"
                  inputAriaLabel="Поиск по наименованию"
                  allowClear
                />
              </>
            }
          />
        ),
        dataIndex: "name",
        key: "name",
        width: "26%",
        render: (value: string, record) => {
          const displayText = value.trim() ? value : record.project_name;
          const { text, truncated } = truncateText(
            displayText,
            NAME_MAX_LENGTH,
          );
          const link = (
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
              {text}
            </Typography.Link>
          );
          return truncated ? <Tooltip title={displayText}>{link}</Tooltip> : link;
        },
      },
      {
        title: (
          <ColumnHeader
            title="Описание"
            controls={
              <>
                <SortIndicator
                  state={getSortState(sortBy, sortDir, "description")}
                  onCycle={() => onSortCycle("description")}
                  ariaLabel="Сортировать по описанию"
                />
                <TextFilterPopover
                  value={descriptionFilter}
                  onChange={onDescriptionFilterChange}
                  ariaLabel="Фильтр по описанию"
                  inputAriaLabel="Поиск по описанию"
                  allowClear
                />
              </>
            }
          />
        ),
        dataIndex: "description",
        key: "description",
        render: (value: string) => {
          if (!value.trim()) {
            return "—";
          }
          const { text, truncated } = truncateText(
            value,
            DESCRIPTION_MAX_LENGTH,
          );
          return truncated ? (
            <Tooltip title={value}>
              <span>{text}</span>
            </Tooltip>
          ) : (
            text
          );
        },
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
    [
      descriptionFilter,
      languageOptions,
      languages,
      nameFilter,
      onDescriptionFilterChange,
      onLanguagesChange,
      onNameFilterChange,
      onOpenAccesses,
      onOpenProject,
      onShareProject,
      onSortCycle,
      sortBy,
      sortDir,
    ],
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
