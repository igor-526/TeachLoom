"use client";

import { DeleteOutlined, EditOutlined } from "@ant-design/icons";
import { Select } from "antd";
import { useState, type MouseEvent } from "react";
import type { CalendarTemplateCardDto } from "@/types/api/calendarTemplates";
import { IconButton } from "@/ui";
import "./schedule.css";

const CREATE_TEMPLATE = "create";

type TemplateSelectProps = {
  templates: CalendarTemplateCardDto[];
  selectedId: string | null;
  loading: boolean;
  onSelect: (template: CalendarTemplateCardDto) => void;
  onCreate: () => void;
  onEdit: (template: CalendarTemplateCardDto) => void;
  onDelete: (template: CalendarTemplateCardDto) => void;
};

/** Кнопки в пункте списка не должны выбирать пункт: Select выбирает по mousedown/click. */
function stopOptionEvent(event: MouseEvent) {
  event.preventDefault();
  event.stopPropagation();
}

/** Селектор шаблонов по образцу `WorkspaceSelect`: основного шаблона нет, действия у каждого. */
export function TemplateSelect({
  templates,
  selectedId,
  loading,
  onSelect,
  onCreate,
  onEdit,
  onDelete,
}: TemplateSelectProps) {
  const [open, setOpen] = useState(false);
  const byId = new Map(templates.map((template) => [template.id, template]));

  const runAction = (
    event: MouseEvent,
    action: (template: CalendarTemplateCardDto) => void,
    template: CalendarTemplateCardDto,
  ) => {
    stopOptionEvent(event);
    setOpen(false);
    action(template);
  };

  return (
    <Select
      aria-label="Шаблон"
      className="schedule-template-select"
      placeholder="Шаблонов нет"
      loading={loading}
      open={open}
      onOpenChange={setOpen}
      value={selectedId ?? undefined}
      options={[
        ...templates.map(({ id, name }) => ({ value: id, label: name })),
        { value: CREATE_TEMPLATE, label: "Добавить шаблон" },
      ]}
      onChange={(templateId: string) => {
        if (templateId === CREATE_TEMPLATE) {
          onCreate();
          return;
        }
        const template = byId.get(templateId);
        if (template) {
          onSelect(template);
        }
      }}
      optionRender={(option) => {
        const template = byId.get(String(option.value));
        return (
          <div className="schedule-workspace-option">
            <span className="schedule-workspace-option__name">{option.label}</span>
            {template ? (
              <span className="schedule-workspace-option__actions">
                <IconButton
                  size="small"
                  tooltip="Изменить"
                  icon={<EditOutlined />}
                  onMouseDown={stopOptionEvent}
                  onClick={(event) => runAction(event, onEdit, template)}
                />
                <IconButton
                  size="small"
                  danger
                  tooltip="Удалить"
                  icon={<DeleteOutlined />}
                  onMouseDown={stopOptionEvent}
                  onClick={(event) => runAction(event, onDelete, template)}
                />
              </span>
            ) : null}
          </div>
        );
      }}
    />
  );
}
