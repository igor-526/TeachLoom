"use client";

import { App, Dropdown } from "antd";
import type { EventContextMenu } from "@/types/ui/schedule";
import "./schedule.css";

type EventContextMenuDropdownProps = {
  /** Координаты ПКМ и занятие; `null` — меню закрыто. */
  menu: EventContextMenu | null;
  onClose: () => void;
  /** Вызывается только после подтверждения; закрытие меню и отмена запрос не отправляют. */
  onDelete: (eventId: string) => Promise<void>;
};

/** Меню ПКМ занятия расписания и шаблона: «Удалить занятие» с подтверждением. */
export function EventContextMenuDropdown({ menu, onClose, onDelete }: EventContextMenuDropdownProps) {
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
        items: [{ key: "delete", label: "Удалить занятие", danger: true }],
        onClick: () => {
          onClose();
          confirmDelete(menu.eventId);
        },
      }}
    >
      <span className="schedule-menu-anchor" style={{ left: menu.left, top: menu.top }} />
    </Dropdown>
  );
}
