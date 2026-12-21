"use client";

import {
  DeleteOutlined,
  EditOutlined,
  FolderOutlined,
  KeyOutlined,
  ShareAltOutlined,
} from "@ant-design/icons";
import {
  Space,
  Table,
  theme,
  Tooltip,
  Typography,
  type TableColumnsType,
} from "antd";
import {
  useMemo,
  type CSSProperties,
  type HTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from "react";
import { truncateText } from "@/lib/text";
import type { FolderCardDto } from "@/types/api/folders";
import type {
  ProjectCardDto,
  ProjectLanguage,
  ProjectSortBy,
  SortDir,
} from "@/types/api/projects";
import type {
  ProjectsDragItem,
  ProjectsTableRow,
} from "@/types/ui/projectsTable";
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
import type { UseProjectsDragAndDropResult } from "../hooks/useProjectsDragAndDrop";
import "./projects-table.css";

const NAME_MAX_LENGTH = 50;
const DESCRIPTION_MAX_LENGTH = 90;

type ProjectsTableProps = {
  rows: ProjectsTableRow[];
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
  onOpenFolder: (folder: FolderCardDto) => void;
  onRenameFolder: (folder: FolderCardDto) => void;
  onDeleteFolder: (folder: FolderCardDto) => void;
  /** Без обработчика кнопки «Удалить» у проектов нет (корень и глобальная выборка). */
  onDeleteProject?: (project: ProjectCardDto) => void;
  dnd: UseProjectsDragAndDropResult;
};

export function projectsRowTitle(row: ProjectsTableRow): string {
  if (row.kind === "folder") {
    return row.folder.name;
  }
  return row.project.name.trim() ? row.project.name : row.project.project_name;
}

function toDragItem(row: ProjectsTableRow): ProjectsDragItem {
  if (row.kind === "folder") {
    return { kind: "folder", id: row.folder.id, title: row.folder.name };
  }
  return {
    kind: "project",
    projectName: row.project.project_name,
    title: projectsRowTitle(row),
  };
}

function isDraggedRow(
  row: ProjectsTableRow,
  item: ProjectsDragItem | null,
): boolean {
  if (item === null) {
    return false;
  }
  if (row.kind === "folder") {
    return item.kind === "folder" && item.id === row.folder.id;
  }
  return item.kind === "project" && item.projectName === row.project.project_name;
}

function truncatedWithTooltip(value: string, max: number): ReactNode {
  const { text, truncated } = truncateText(value, max);
  return truncated ? (
    <Tooltip title={value}>
      <span>{text}</span>
    </Tooltip>
  ) : (
    text
  );
}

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
  rows,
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
  onOpenFolder,
  onRenameFolder,
  onDeleteFolder,
  onDeleteProject,
  dnd,
}: ProjectsTableProps) {
  const { token } = theme.useToken();
  const languageOptions = useMemo(
    () => PROJECT_LANGUAGE_OPTIONS.map((item) => ({ ...item })),
    [],
  );

  const columns: TableColumnsType<ProjectsTableRow> = useMemo(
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
        key: "language",
        width: 110,
        render: (_: unknown, row) => {
          if (row.kind === "folder") {
            return (
              <Tooltip title="Папка">
                <FolderOutlined
                  aria-label="Папка"
                  data-testid={`folder-icon-${row.folder.id}`}
                  style={{ color: token.colorWarning, fontSize: 16 }}
                />
              </Tooltip>
            );
          }
          const record = row.project;
          const value = record.language;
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
        key: "name",
        width: "26%",
        render: (_: unknown, row) => {
          if (row.kind === "folder") {
            return (
              <Typography.Text strong>
                {truncatedWithTooltip(row.folder.name, NAME_MAX_LENGTH)}
              </Typography.Text>
            );
          }
          const record = row.project;
          const displayText = projectsRowTitle(row);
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
        key: "description",
        render: (_: unknown, row) => {
          const value =
            row.kind === "folder" ? row.folder.description : row.project.description;
          if (!value.trim()) {
            return "—";
          }
          return truncatedWithTooltip(value, DESCRIPTION_MAX_LENGTH);
        },
      },
      {
        title: "Действия",
        key: "actions",
        width: 140,
        onCell: () => ({
          onClick: (event) => {
            event.stopPropagation();
          },
        }),
        render: (_: unknown, row) => {
          if (row.kind === "folder") {
            return (
              <Space size="small" onClick={(event) => event.stopPropagation()}>
                <IconButton
                  tooltip="Переименовать"
                  icon={<EditOutlined />}
                  type="default"
                  onClick={(event) => {
                    event.stopPropagation();
                    onRenameFolder(row.folder);
                  }}
                />
                <IconButton
                  tooltip="Удалить"
                  icon={<DeleteOutlined />}
                  type="default"
                  danger
                  onClick={(event) => {
                    event.stopPropagation();
                    onDeleteFolder(row.folder);
                  }}
                />
              </Space>
            );
          }
          const record = row.project;
          return (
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
            {onDeleteProject ? (
              <IconButton
                tooltip="Удалить из этой папки"
                icon={<DeleteOutlined />}
                type="default"
                danger
                onClick={(event) => {
                  event.stopPropagation();
                  onDeleteProject(record);
                }}
              />
            ) : null}
          </Space>
          );
        },
      },
    ],
    [
      descriptionFilter,
      languageOptions,
      languages,
      nameFilter,
      onDeleteFolder,
      onDeleteProject,
      onDescriptionFilterChange,
      onLanguagesChange,
      onNameFilterChange,
      onOpenAccesses,
      onOpenProject,
      onRenameFolder,
      onShareProject,
      onSortCycle,
      sortBy,
      sortDir,
      token.colorWarning,
    ],
  );

  const tableStyle = {
    "--projects-folder-bg": token.colorWarningBg,
    "--projects-drop-bg": token.colorPrimaryBg,
    "--projects-drop-border": token.colorPrimary,
  } as CSSProperties;

  const rowProps = (row: ProjectsTableRow): HTMLAttributes<HTMLElement> => {
    const dragging = dnd.dragItem !== null;
    const isDragged = isDraggedRow(row, dnd.dragItem);
    const classNames = [`projects-row--${row.kind}`];
    if (isDragged) {
      classNames.push("projects-row--dragging");
    } else if (dragging && row.kind === "project") {
      classNames.push("projects-row--unavailable");
    }
    if (dnd.overKey === row.key) {
      classNames.push("projects-row--drop-target");
    }
    const target =
      row.kind === "folder"
        ? dnd.targetProps({
            key: row.key,
            folderId: row.folder.id,
            title: row.folder.name,
          })
        : {};
    return {
      ...dnd.sourceProps(toDragItem(row)),
      ...target,
      className: classNames.join(" "),
      style: { cursor: "pointer" },
      onClick: () => {
        if (row.kind === "folder") {
          onOpenFolder(row.folder);
        } else {
          onSelectProject(row.project);
        }
      },
    };
  };

  return (
    <Table<ProjectsTableRow>
      className="projects-table"
      style={tableStyle}
      rowKey="key"
      columns={columns}
      dataSource={rows}
      loading={loading}
      pagination={false}
      scroll={{ y: "100%" }}
      onRow={rowProps}
    />
  );
}
