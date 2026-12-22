"use client";

import { HolderOutlined } from "@ant-design/icons";
import { Badge, Button } from "antd";
import { useEffect, useRef } from "react";
import type { CalendarStatusDto, CalendarStatusSettingsDto } from "@/types/api/calendarStatuses";
import { useStatusDragAndDrop } from "../hooks/useStatusDragAndDrop";
import { statusSwatch } from "../services/calendarStatuses";

type StatusListProps = {
  settings: CalendarStatusSettingsDto;
  reordering: boolean;
  move: (from: number, to: number) => Promise<boolean>;
  onOpen: (status: CalendarStatusDto) => void;
};

export function StatusList({ settings, reordering, move, onOpen }: StatusListProps) {
  const { statuses } = settings;
  const order = useStatusDragAndDrop(statuses, move);
  const handles = useRef(new Map<string, HTMLElement>());
  const { focusId, clearFocus } = order;

  useEffect(() => {
    if (focusId === null || reordering) return;
    handles.current.get(focusId)?.focus();
    clearFocus();
  }, [focusId, reordering, statuses, clearFocus]);

  return (
    <div className="status-settings__list" onDrop={order.drop} onDragOver={(event) => {
      if (order.draggingId !== null) event.preventDefault();
    }}>
      {statuses.map((status, index) => {
        const className = [
          "status-settings__row",
          order.draggingId === status.id && "status-settings__row--dragging",
          order.dropIndex === index && "status-settings__row--drop-before",
          order.dropIndex === statuses.length && index === statuses.length - 1
            && "status-settings__row--drop-after",
        ].filter(Boolean).join(" ");
        return (
          <div
            key={status.id}
            className={className}
            data-testid={`status-row-${status.id}`}
            onDragOver={(event) => order.dragOver(event, index)}
          >
            <Button
              ref={(node) => {
                if (node) handles.current.set(status.id, node);
                else handles.current.delete(status.id);
              }}
              className="status-settings__handle"
              type="text"
              icon={<HolderOutlined />}
              aria-label={`Переместить статус «${status.name}»`}
              disabled={reordering}
              draggable={!reordering}
              onDragStart={(event) => {
                const row = event.currentTarget.closest(".status-settings__row");
                if (row) event.dataTransfer?.setDragImage?.(row, 16, 16);
                order.startDrag(event, status.id);
              }}
              onDragEnd={order.endDrag}
              onKeyDown={(event) => order.keyDown(event, index)}
            />
            <Button className="status-settings__open" block type="text" onClick={() => onOpen(status)}>
              <Badge color={statusSwatch(settings, status).color} />
              {status.name}
            </Button>
          </div>
        );
      })}
    </div>
  );
}
