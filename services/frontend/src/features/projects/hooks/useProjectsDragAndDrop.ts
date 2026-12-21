"use client";

import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import type {
  ProjectsDragItem,
  ProjectsDropTarget,
} from "@/types/ui/projectsTable";

export type DragSourceProps = {
  draggable: boolean;
  onDragStart: (event: DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
};

export type DropTargetProps = {
  onDragEnter: (event: DragEvent<HTMLElement>) => void;
  onDragOver: (event: DragEvent<HTMLElement>) => void;
  onDragLeave: () => void;
  onDrop: (event: DragEvent<HTMLElement>) => void;
};

export type UseProjectsDragAndDropOptions = {
  enabled: boolean;
  currentFolderId: string | null;
  onDropItem: (item: ProjectsDragItem, target: ProjectsDropTarget) => void;
};

export type UseProjectsDragAndDropResult = {
  dragItem: ProjectsDragItem | null;
  overKey: string | null;
  canDropOn: (target: ProjectsDropTarget) => boolean;
  sourceProps: (item: ProjectsDragItem) => DragSourceProps;
  targetProps: (target: ProjectsDropTarget) => DropTargetProps;
};

export function isAllowedDropTarget(
  item: ProjectsDragItem | null,
  target: ProjectsDropTarget,
  currentFolderId: string | null,
): boolean {
  if (item === null || target.folderId === currentFolderId) {
    return false;
  }
  if (item.kind === "project") {
    // В корне проект есть всегда: перенос «в корень» не поддерживается.
    return target.folderId !== null;
  }
  return target.folderId !== item.id;
}

/** Нативное HTML5-перетаскивание строк таблицы на папки и хлебные крошки. */
export function useProjectsDragAndDrop({
  enabled,
  currentFolderId,
  onDropItem,
}: UseProjectsDragAndDropOptions): UseProjectsDragAndDropResult {
  const [dragItem, setDragItem] = useState<ProjectsDragItem | null>(null);
  const [overKey, setOverKey] = useState<string | null>(null);
  // dragenter/dragleave приходят и от дочерних элементов цели.
  const enterCountsRef = useRef(new Map<string, number>());

  const resetDrag = useCallback(() => {
    enterCountsRef.current.clear();
    setDragItem(null);
    setOverKey(null);
  }, []);

  useEffect(() => {
    if (dragItem === null) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        resetDrag();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [dragItem, resetDrag]);

  const activeItem = enabled ? dragItem : null;

  const canDropOn = useCallback(
    (target: ProjectsDropTarget) =>
      isAllowedDropTarget(activeItem, target, currentFolderId),
    [activeItem, currentFolderId],
  );

  const sourceProps = useCallback(
    (item: ProjectsDragItem): DragSourceProps => ({
      draggable: enabled,
      onDragStart: (event) => {
        if (!enabled) {
          event.preventDefault();
          return;
        }
        if (event.dataTransfer) {
          event.dataTransfer.effectAllowed = "copyMove";
          event.dataTransfer.setData("text/plain", item.title);
        }
        enterCountsRef.current.clear();
        setOverKey(null);
        setDragItem(item);
      },
      onDragEnd: resetDrag,
    }),
    [enabled, resetDrag],
  );

  const targetProps = useCallback(
    (target: ProjectsDropTarget): DropTargetProps => ({
      onDragEnter: (event) => {
        if (!canDropOn(target)) {
          return;
        }
        event.preventDefault();
        const counts = enterCountsRef.current;
        counts.set(target.key, (counts.get(target.key) ?? 0) + 1);
        setOverKey(target.key);
      },
      onDragOver: (event) => {
        if (!canDropOn(target)) {
          return;
        }
        event.preventDefault();
        if (event.dataTransfer) {
          event.dataTransfer.dropEffect = "move";
        }
      },
      onDragLeave: () => {
        const counts = enterCountsRef.current;
        const next = (counts.get(target.key) ?? 0) - 1;
        if (next > 0) {
          counts.set(target.key, next);
          return;
        }
        counts.delete(target.key);
        setOverKey((prev) => (prev === target.key ? null : prev));
      },
      onDrop: (event) => {
        event.preventDefault();
        const item = activeItem;
        const allowed = canDropOn(target);
        resetDrag();
        if (item !== null && allowed) {
          onDropItem(item, target);
        }
      },
    }),
    [activeItem, canDropOn, onDropItem, resetDrag],
  );

  return {
    dragItem: activeItem,
    overKey: activeItem === null ? null : overKey,
    canDropOn,
    sourceProps,
    targetProps,
  };
}
