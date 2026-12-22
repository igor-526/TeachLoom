"use client";

import { useCallback, useState } from "react";
import type { DragEvent, KeyboardEvent } from "react";
import type { CalendarStatusDto } from "@/types/api/calendarStatuses";

type Move = (from: number, to: number) => Promise<boolean>;

/** Состояние перетаскивания статуса за ручку и переноса стрелками с клавиатуры. */
export function useStatusDragAndDrop(statuses: CalendarStatusDto[], move: Move) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  // Позиция вставки между строками: 0 — перед первой, length — после последней.
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  // На время запроса ручки заблокированы и теряют фокус; после ответа его возвращают перемещённому статусу.
  const [focusId, setFocusId] = useState<string | null>(null);
  const clearFocus = useCallback(() => setFocusId(null), []);

  function startDrag(event: DragEvent<HTMLElement>, id: string) {
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", id);
    }
    setDraggingId(id);
  }

  function endDrag() {
    setDraggingId(null);
    setDropIndex(null);
  }

  function dragOver(event: DragEvent<HTMLElement>, index: number) {
    if (draggingId === null) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
    const rect = event.currentTarget.getBoundingClientRect();
    setDropIndex(event.clientY > rect.top + rect.height / 2 ? index + 1 : index);
  }

  function drop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    const from = statuses.findIndex(({ id }) => id === draggingId);
    const target = dropIndex;
    endDrag();
    if (from < 0 || target === null) return;
    void move(from, target > from ? target - 1 : target);
  }

  function keyDown(event: KeyboardEvent<HTMLElement>, index: number) {
    const shift = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (shift === 0) return;
    event.preventDefault();
    setFocusId(statuses[index].id);
    void move(index, index + shift);
  }

  return {
    draggingId,
    dropIndex,
    focusId,
    clearFocus,
    startDrag,
    endDrag,
    dragOver,
    drop,
    keyDown,
  };
}
