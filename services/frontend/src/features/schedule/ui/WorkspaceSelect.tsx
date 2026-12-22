"use client";

import { DeleteOutlined, EditOutlined } from "@ant-design/icons";
import { Select } from "antd";
import { useState, type MouseEvent } from "react";
import type { CalendarWorkspaceCardDto } from "@/types/api/calendarWorkspaces";
import { IconButton } from "@/ui";
import "./schedule.css";

const CREATE_WORKSPACE = "create";

type WorkspaceSelectProps = {
  workspaces: CalendarWorkspaceCardDto[];
  selectedId: string | null;
  loading: boolean;
  onSelect: (workspace: CalendarWorkspaceCardDto) => void;
  onCreate: () => void;
  onEdit: (workspace: CalendarWorkspaceCardDto) => void;
  onDelete: (workspace: CalendarWorkspaceCardDto) => void;
};

/** Кнопки в пункте списка не должны выбирать пункт: Select выбирает по mousedown/click. */
function stopOptionEvent(event: MouseEvent) {
  event.preventDefault();
  event.stopPropagation();
}

export function WorkspaceSelect({
  workspaces,
  selectedId,
  loading,
  onSelect,
  onCreate,
  onEdit,
  onDelete,
}: WorkspaceSelectProps) {
  const [open, setOpen] = useState(false);
  const byId = new Map(workspaces.map((workspace) => [workspace.id, workspace]));

  const runAction = (
    event: MouseEvent,
    action: (workspace: CalendarWorkspaceCardDto) => void,
    workspace: CalendarWorkspaceCardDto,
  ) => {
    stopOptionEvent(event);
    setOpen(false);
    action(workspace);
  };

  return (
    <Select
      aria-label="Воркспейс"
      className="schedule-workspace-select"
      loading={loading}
      open={open}
      onOpenChange={setOpen}
      value={selectedId ?? undefined}
      options={[
        ...workspaces.map(({ id, name }) => ({ value: id, label: name })),
        { value: CREATE_WORKSPACE, label: "Добавить воркспейс" },
      ]}
      onChange={(workspaceId: string) => {
        if (workspaceId === CREATE_WORKSPACE) {
          onCreate();
          return;
        }
        const workspace = byId.get(workspaceId);
        if (workspace) {
          onSelect(workspace);
        }
      }}
      optionRender={(option) => {
        const workspace = byId.get(String(option.value));
        return (
          <div className="schedule-workspace-option">
            <span className="schedule-workspace-option__name">{option.label}</span>
            {workspace && !workspace.is_main ? (
              <span className="schedule-workspace-option__actions">
                <IconButton
                  size="small"
                  tooltip="Изменить"
                  icon={<EditOutlined />}
                  onMouseDown={stopOptionEvent}
                  onClick={(event) => runAction(event, onEdit, workspace)}
                />
                <IconButton
                  size="small"
                  danger
                  tooltip="Удалить"
                  icon={<DeleteOutlined />}
                  onMouseDown={stopOptionEvent}
                  onClick={(event) => runAction(event, onDelete, workspace)}
                />
              </span>
            ) : null}
          </div>
        );
      }}
    />
  );
}
