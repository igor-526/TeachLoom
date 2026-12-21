"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { nextSortState } from "@/lib/sort";
import type {
  ProjectCardDto,
  ProjectLanguage,
  ProjectSortBy,
  ProjectsQueryDto,
  SortDir,
} from "@/types/api/projects";
import type { SortState } from "@/types/ui/sort";
import {
  isEnumFilterActive,
  isTextFilterActive,
} from "@/ui/filters/filterTrigger";
import {
  buildProjectsQueryString,
  fetchProjects,
  isAbortError,
  resolveProjectsErrorMessage,
} from "../services/projects";

export const TEXT_FILTER_DEBOUNCE_MS = 300;

type ProjectsListState = {
  key: string;
  projects: ProjectCardDto[];
  error: string | null;
};

export type UseProjectsListResult = {
  projects: ProjectCardDto[];
  loading: boolean;
  error: string | null;
  reload: () => void;
};

export type UseProjectsFiltersResult = {
  languages: ProjectLanguage[];
  name: string;
  description: string;
  sortBy: ProjectSortBy | null;
  sortDir: SortDir | null;
  appliedQuery: ProjectsQueryDto;
  isResetDisabled: boolean;
  globalMode: boolean;
  isGlobalSelection: boolean;
  setLanguages: (values: ProjectLanguage[]) => void;
  setName: (value: string) => void;
  setDescription: (value: string) => void;
  cycleSort: (column: ProjectSortBy) => void;
  reset: () => void;
  toggleGlobalMode: () => void;
};

export type UseProjectsListOptions = {
  enabled?: boolean;
};

function parseProjectsQueryKey(queryKey: string): ProjectsQueryDto | undefined {
  if (!queryKey) {
    return undefined;
  }
  const params = new URLSearchParams(queryKey);
  const folderId = params.get("folder_id") ?? undefined;
  const languages = params.getAll("language") as ProjectLanguage[];
  const name = params.get("name") ?? undefined;
  const description = params.get("description") ?? undefined;
  const sortBy = (params.get("sort_by") as ProjectSortBy | null) ?? null;
  const sortDir = (params.get("sort_dir") as SortDir | null) ?? null;
  return {
    folderId,
    languages: languages.length > 0 ? languages : undefined,
    name,
    description,
    sortBy,
    sortDir,
  };
}

export function useProjectsFilters(): UseProjectsFiltersResult {
  const [languages, setLanguages] = useState<ProjectLanguage[]>([]);
  const [name, setNameState] = useState("");
  const [description, setDescriptionState] = useState("");
  const [debouncedName, setDebouncedName] = useState("");
  const [debouncedDescription, setDebouncedDescription] = useState("");
  const [sortBy, setSortBy] = useState<ProjectSortBy | null>(null);
  const [sortDir, setSortDir] = useState<SortDir | null>(null);
  const [globalMode, setGlobalMode] = useState(false);

  const nameTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const descriptionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  useEffect(() => {
    return () => {
      if (nameTimerRef.current !== null) {
        clearTimeout(nameTimerRef.current);
      }
      if (descriptionTimerRef.current !== null) {
        clearTimeout(descriptionTimerRef.current);
      }
    };
  }, []);

  const setName = useCallback((value: string) => {
    setNameState(value);
    if (nameTimerRef.current !== null) {
      clearTimeout(nameTimerRef.current);
    }
    nameTimerRef.current = setTimeout(() => {
      nameTimerRef.current = null;
      setDebouncedName(value);
    }, TEXT_FILTER_DEBOUNCE_MS);
  }, []);

  const setDescription = useCallback((value: string) => {
    setDescriptionState(value);
    if (descriptionTimerRef.current !== null) {
      clearTimeout(descriptionTimerRef.current);
    }
    descriptionTimerRef.current = setTimeout(() => {
      descriptionTimerRef.current = null;
      setDebouncedDescription(value);
    }, TEXT_FILTER_DEBOUNCE_MS);
  }, []);

  const cycleSort = useCallback(
    (column: ProjectSortBy) => {
      const current: SortState =
        sortBy === column ? (sortDir ?? "none") : "none";
      const next = nextSortState(current);
      if (next === "none") {
        setSortBy(null);
        setSortDir(null);
      } else {
        setSortBy(column);
        setSortDir(next);
      }
    },
    [sortBy, sortDir],
  );

  const reset = useCallback(() => {
    if (nameTimerRef.current !== null) {
      clearTimeout(nameTimerRef.current);
      nameTimerRef.current = null;
    }
    if (descriptionTimerRef.current !== null) {
      clearTimeout(descriptionTimerRef.current);
      descriptionTimerRef.current = null;
    }
    setLanguages([]);
    setNameState("");
    setDescriptionState("");
    setDebouncedName("");
    setDebouncedDescription("");
    setSortBy(null);
    setSortDir(null);
  }, []);

  const toggleGlobalMode = useCallback(() => {
    setGlobalMode((prev) => !prev);
  }, []);

  const hasAppliedFilter =
    isEnumFilterActive(languages) ||
    isTextFilterActive(debouncedName) ||
    isTextFilterActive(debouncedDescription);
  const isGlobalSelection = globalMode && hasAppliedFilter;

  const isResetDisabled =
    !isEnumFilterActive(languages) &&
    !isTextFilterActive(name) &&
    !isTextFilterActive(description) &&
    sortBy === null;

  const appliedQuery = useMemo<ProjectsQueryDto>(
    () => ({
      languages,
      name: debouncedName,
      description: debouncedDescription,
      sortBy,
      sortDir,
    }),
    [languages, debouncedName, debouncedDescription, sortBy, sortDir],
  );

  return {
    languages,
    name,
    description,
    sortBy,
    sortDir,
    appliedQuery,
    isResetDisabled,
    globalMode,
    isGlobalSelection,
    setLanguages,
    setName,
    setDescription,
    cycleSort,
    reset,
    toggleGlobalMode,
  };
}

export function useProjectsList(
  query?: ProjectsQueryDto,
  { enabled = true }: UseProjectsListOptions = {},
): UseProjectsListResult {
  const queryKey = buildProjectsQueryString(query);
  const [reloadToken, setReloadToken] = useState(0);
  const requestKey = enabled ? `${queryKey}|${reloadToken}` : "";
  const [state, setState] = useState<ProjectsListState>({
    key: "",
    projects: [],
    error: null,
  });

  useEffect(() => {
    if (!requestKey) {
      return;
    }
    const controller = new AbortController();
    const parsedQuery = parseProjectsQueryKey(queryKey);

    fetchProjects(parsedQuery, controller.signal)
      .then((projects) => {
        if (controller.signal.aborted) {
          return;
        }
        setState({ key: requestKey, projects, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setState({
          key: requestKey,
          projects: [],
          error: resolveProjectsErrorMessage(err),
        });
      });

    return () => {
      controller.abort();
    };
  }, [queryKey, requestKey]);

  const reload = useCallback(() => {
    setReloadToken((prev) => prev + 1);
  }, []);

  if (!requestKey) {
    return { projects: [], loading: false, error: null, reload };
  }

  const isPending = state.key !== requestKey;

  return {
    projects: isPending ? [] : state.projects,
    loading: isPending,
    error: isPending ? null : state.error,
    reload,
  };
}
