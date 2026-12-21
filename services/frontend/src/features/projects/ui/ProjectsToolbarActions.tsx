"use client";

import {
  FilterOutlined,
  FolderAddOutlined,
  GlobalOutlined,
} from "@ant-design/icons";
import { Button, Space, Tooltip } from "antd";

export const GLOBAL_MODE_OFF_HINT =
  "Глобальная фильтрация выключена: фильтры применяются к текущей папке";
export const GLOBAL_MODE_ON_HINT =
  "Глобальная фильтрация включена: фильтры применяются ко всем проектам";

type ProjectsToolbarActionsProps = {
  createDisabled: boolean;
  globalMode: boolean;
  resetDisabled: boolean;
  onCreateFolder: () => void;
  onToggleGlobalMode: () => void;
  onReset: () => void;
};

export function ProjectsToolbarActions({
  createDisabled,
  globalMode,
  resetDisabled,
  onCreateFolder,
  onToggleGlobalMode,
  onReset,
}: ProjectsToolbarActionsProps) {
  return (
    <Space size="small" data-testid="projects-toolbar-actions">
      <Tooltip title="Создать папку в текущей папке">
        <Button
          icon={<FolderAddOutlined />}
          aria-label="Создать папку"
          disabled={createDisabled}
          onClick={onCreateFolder}
        >
          Папка
        </Button>
      </Tooltip>
      <Space.Compact>
        <Tooltip title={globalMode ? GLOBAL_MODE_ON_HINT : GLOBAL_MODE_OFF_HINT}>
          <Button
            aria-label="Глобальная фильтрация"
            aria-pressed={globalMode}
            color="primary"
            variant={globalMode ? "solid" : "outlined"}
            icon={<GlobalOutlined />}
            onClick={onToggleGlobalMode}
          />
        </Tooltip>
        <Tooltip title="Сбросить все фильтры">
          <Button
            danger
            variant="outlined"
            icon={<FilterOutlined />}
            disabled={resetDisabled}
            onClick={onReset}
          >
            Сбросить
          </Button>
        </Tooltip>
      </Space.Compact>
    </Space>
  );
}
