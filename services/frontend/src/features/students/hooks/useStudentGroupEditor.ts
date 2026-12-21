"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  StudentGroupDetailDto,
  StudentGroupWriteRequestDto,
} from "@/types/api/studentGroups";
import type { StudentCardDto } from "@/types/api/students";
import {
  createStudentGroup,
  deleteStudentGroup,
  fetchStudentGroup,
  updateStudentGroup,
} from "../services/studentGroups";
import {
  fetchStudents,
  isAbortError,
  isNotFoundError,
  resolveStudentsErrorMessage,
} from "../services/students";

type EditorState = {
  key: string;
  group: StudentGroupDetailDto | null;
  students: StudentCardDto[];
  notFound: boolean;
  error: string | null;
};

export type UseStudentGroupEditorResult = {
  loading: boolean;
  group: StudentGroupDetailDto | null;
  students: StudentCardDto[];
  notFound: boolean;
  error: string | null;
  save: (payload: StudentGroupWriteRequestDto) => Promise<StudentGroupDetailDto>;
  remove: () => Promise<void>;
};

/** Данные модального окна группы: карточка (в режиме изменения) и все ученики для состава. */
export function useStudentGroupEditor(
  groupId: string | null,
  sessionKey: number,
  enabled = true,
): UseStudentGroupEditorResult {
  const requestKey = `${groupId ?? "new"}|${sessionKey}`;
  const [state, setState] = useState<EditorState>({
    key: "",
    group: null,
    students: [],
    notFound: false,
    error: null,
  });

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;

    Promise.all([
      groupId === null ? Promise.resolve(null) : fetchStudentGroup(groupId, signal),
      fetchStudents(signal),
    ])
      .then(([group, students]) => {
        if (signal.aborted) {
          return;
        }
        setState({ key: requestKey, group, students, notFound: false, error: null });
      })
      .catch((err: unknown) => {
        if (signal.aborted || isAbortError(err)) {
          return;
        }
        setState({
          key: requestKey,
          group: null,
          students: [],
          notFound: isNotFoundError(err),
          error: resolveStudentsErrorMessage(err),
        });
      });

    return () => {
      controller.abort();
    };
  }, [enabled, groupId, requestKey]);

  const save = useCallback(
    (payload: StudentGroupWriteRequestDto) =>
      groupId === null
        ? createStudentGroup(payload)
        : updateStudentGroup(groupId, payload),
    [groupId],
  );

  const remove = useCallback(async () => {
    if (groupId !== null) {
      await deleteStudentGroup(groupId);
    }
  }, [groupId]);

  const isPending = state.key !== requestKey;

  return {
    loading: isPending,
    group: isPending ? null : state.group,
    students: isPending ? [] : state.students,
    notFound: !isPending && state.notFound,
    error: isPending ? null : state.error,
    save,
    remove,
  };
}
