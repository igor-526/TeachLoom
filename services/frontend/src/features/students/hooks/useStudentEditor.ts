"use client";

import { useCallback, useEffect, useState } from "react";
import type { StudentGroupCardDto } from "@/types/api/studentGroups";
import type { StudentDetailDto } from "@/types/api/students";
import type { StudentFormValues } from "@/types/ui/studentsTable";
import { fetchStudentGroups } from "../services/studentGroups";
import {
  createStudent,
  deleteStudent,
  fetchStudent,
  isAbortError,
  isNotFoundError,
  resolveStudentsErrorMessage,
  updateStudent,
} from "../services/students";

type EditorState = {
  key: string;
  student: StudentDetailDto | null;
  groups: StudentGroupCardDto[];
  notFound: boolean;
  error: string | null;
};

export type UseStudentEditorResult = {
  loading: boolean;
  student: StudentDetailDto | null;
  groups: StudentGroupCardDto[];
  notFound: boolean;
  error: string | null;
  save: (values: StudentFormValues) => Promise<StudentDetailDto>;
  remove: () => Promise<void>;
};

/** Данные модального окна ученика: карточка (в режиме изменения) и варианты групп. */
export function useStudentEditor(
  studentId: string | null,
  sessionKey: number,
  enabled = true,
): UseStudentEditorResult {
  const requestKey = `${studentId ?? "new"}|${sessionKey}`;
  const [state, setState] = useState<EditorState>({
    key: "",
    student: null,
    groups: [],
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
      studentId === null ? Promise.resolve(null) : fetchStudent(studentId, signal),
      fetchStudentGroups(signal),
    ])
      .then(([student, groups]) => {
        if (signal.aborted) {
          return;
        }
        setState({ key: requestKey, student, groups, notFound: false, error: null });
      })
      .catch((err: unknown) => {
        if (signal.aborted || isAbortError(err)) {
          return;
        }
        setState({
          key: requestKey,
          student: null,
          groups: [],
          notFound: isNotFoundError(err),
          error: resolveStudentsErrorMessage(err),
        });
      });

    return () => {
      controller.abort();
    };
  }, [enabled, requestKey, studentId]);

  const save = useCallback(
    (values: StudentFormValues) =>
      studentId === null ? createStudent(values) : updateStudent(studentId, values),
    [studentId],
  );

  const remove = useCallback(async () => {
    if (studentId !== null) {
      await deleteStudent(studentId);
    }
  }, [studentId]);

  const isPending = state.key !== requestKey;

  return {
    loading: isPending,
    student: isPending ? null : state.student,
    groups: isPending ? [] : state.groups,
    notFound: !isPending && state.notFound,
    error: isPending ? null : state.error,
    save,
    remove,
  };
}
