"use client";

import { CheckOutlined } from "@ant-design/icons";
import { App, Badge, Dropdown, type MenuProps } from "antd";
import { statusSwatch } from "@/features/settings/services/calendarStatuses";
import type { CalendarStatusSettingsDto } from "@/types/api/calendarStatuses";
import type { EventContextMenu } from "@/types/ui/schedule";
import "./schedule.css";

type EventContextMenuDropdownProps = {
  /** Координаты ПКМ и занятие; `null` — меню закрыто. */
  menu: EventContextMenu | null;
  settings?: CalendarStatusSettingsDto | null;
  statusId?: string | null;
  busy?: boolean;
  onStatusChange?: (eventId: string, statusId: string | null) => Promise<void>;
  onClose: () => void;
  /** Вызывается только после подтверждения; закрытие меню и отмена запрос не отправляют. */
  onDelete: (eventId: string) => Promise<void>;
};

export function EventContextMenuDropdown({
  menu, onClose, onDelete, settings, statusId, busy, onStatusChange,
}: EventContextMenuDropdownProps) {
  const { modal } = App.useApp();

  if (!menu) {
    return null;
  }

  const confirmDelete = (eventId: string) => {
    modal.confirm({
      title: "Удалить занятие?",
      okText: "Удалить",
      okButtonProps: { danger: true },
      cancelText: "Отмена",
      onOk: () => onDelete(eventId),
    });
  };

  const items: MenuProps["items"] = [];
  if (settings) {
    const choices = [
      { id: null, name: "Без статуса", color: settings.no_status_color.color },
      ...settings.statuses.map((status) => ({
        ...status,
        color: statusSwatch(settings, status).color,
      })),
    ];
    for (const choice of choices) {
      const current = choice.id === statusId;
      items.push({
        key: choice.id ?? "none",
        icon: <Badge color={choice.color} />,
        label: choice.name,
        extra: current && <CheckOutlined aria-hidden />,
        disabled: current || busy,
      });
    }
    items.push({ type: "divider" });
  }
  items.push({ key: "delete", label: "Удалить занятие", danger: true });

  return (
    <Dropdown
      key={`${menu.eventId}:${menu.left}:${menu.top}`}
      open
      autoFocus
      trigger={["click"]}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      menu={{
        items,
        style: { maxHeight: "70vh", overflowY: "auto" },
        onClick: ({ key }) => {
          onClose();
          if (key === "delete") confirmDelete(menu.eventId);
          else void onStatusChange?.(menu.eventId, key === "none" ? null : key);
        },
      }}
    >
      <span className="schedule-menu-anchor" style={{ left: menu.left, top: menu.top }} />
    </Dropdown>
  );
}
