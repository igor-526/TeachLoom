"use client";

import { useCallback, useMemo, useState } from "react";
import type { StudentCardDto } from "@/types/api/students";
import type { GroupMembersPanel } from "@/types/ui/studentsTable";
import { splitGroupMembers, type GroupMembersSplit } from "../services/studentGroups";

export type UseGroupMembersResult = GroupMembersSplit & {
  search: string;
  setSearch: (value: string) => void;
  draggingId: string | null;
  /** Панель, из которой перетаскивают ученика; цель — другая панель. */
  draggingFrom: GroupMembersPanel | null;
  move: (studentId: string, target: GroupMembersPanel) => void;
  startDrag: (studentId: string) => void;
  endDrag: () => void;
  dropOn: (target: GroupMembersPanel) => void;
  /** Итоговый состав в порядке списка учеников. */
  studentIds: () => string[];
};

/** Локальный состав группы до «Сохранить»: две панели, общий поиск, перенос. */
export function useGroupMembers(
  students: StudentCardDto[],
  initialIds: readonly string[],
): UseGroupMembersResult {
  const [memberIds, setMemberIds] = useState<ReadonlySet<string>>(
    () => new Set(initialIds),
  );
  const [search, setSearch] = useState("");
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const split = useMemo(
    () => splitGroupMembers(students, memberIds, search),
    [memberIds, search, students],
  );

  const move = useCallback((studentId: string, target: GroupMembersPanel) => {
    setMemberIds((prev) => {
      if (prev.has(studentId) === (target === "in")) {
        return prev;
      }
      const next = new Set(prev);
      if (target === "in") {
        next.add(studentId);
      } else {
        next.delete(studentId);
      }
      return next;
    });
  }, []);

  const endDrag = useCallback(() => {
    setDraggingId(null);
  }, []);

  const dropOn = useCallback(
    (target: GroupMembersPanel) => {
      if (draggingId !== null) {
        move(draggingId, target);
      }
      setDraggingId(null);
    },
    [draggingId, move],
  );

  const studentIds = useCallback(
    () => students.filter((student) => memberIds.has(student.id)).map((s) => s.id),
    [memberIds, students],
  );

  let draggingFrom: GroupMembersPanel | null = null;
  if (draggingId !== null) {
    draggingFrom = memberIds.has(draggingId) ? "in" : "out";
  }

  return {
    ...split,
    search,
    setSearch,
    draggingId,
    draggingFrom,
    move,
    startDrag: setDraggingId,
    endDrag,
    dropOn,
    studentIds,
  };
}
