"use client";

import { useCallback, useEffect, useState } from "react";
import type { StudentTreeSectionDto } from "@/types/api/students";
import {
  fetchStudentsTree,
  isAbortError,
  resolveStudentsErrorMessage,
} from "../services/students";

export const STUDENTS_SEARCH_DEBOUNCE_MS = 300;

type TreeState = {
  key: string;
  sections: StudentTreeSectionDto[];
  error: string | null;
};

export type UseStudentsTreeResult = {
  search: string;
  appliedSearch: string;
  setSearch: (value: string) => void;
  reset: () => void;
  sections: StudentTreeSectionDto[];
  loading: boolean;
  error: string | null;
  reload: () => void;
};

export function useStudentsTree(): UseStudentsTreeResult {
  const [search, setSearchValue] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [reloadToken, setReloadToken] = useState(0);
  const requestKey = `${appliedSearch}|${reloadToken}`;
  const [state, setState] = useState<TreeState>({
    key: "",
    sections: [],
    error: null,
  });

  useEffect(() => {
    const normalized = search.trim();
    if (normalized === appliedSearch) {
      return;
    }
    const timer = setTimeout(() => {
      setAppliedSearch(normalized);
    }, STUDENTS_SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [appliedSearch, search]);

  useEffect(() => {
    const controller = new AbortController();

    fetchStudentsTree(appliedSearch, controller.signal)
      .then((sections) => {
        if (controller.signal.aborted) {
          return;
        }
        setState({ key: requestKey, sections, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setState({
          key: requestKey,
          sections: [],
          error: resolveStudentsErrorMessage(err),
        });
      });

    return () => {
      controller.abort();
    };
  }, [appliedSearch, requestKey]);

  const setSearch = useCallback((value: string) => {
    setSearchValue(value);
  }, []);

  const reset = useCallback(() => {
    setSearchValue("");
    setAppliedSearch("");
  }, []);

  const reload = useCallback(() => {
    setReloadToken((prev) => prev + 1);
  }, []);

  const isPending = state.key !== requestKey;

  return {
    search,
    appliedSearch,
    setSearch,
    reset,
    sections: state.sections,
    loading: isPending,
    error: isPending ? null : state.error,
    reload,
  };
}
