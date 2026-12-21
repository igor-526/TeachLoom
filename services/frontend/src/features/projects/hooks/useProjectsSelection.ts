"use client";

import { useMemo } from "react";
import type { FolderSortBy, FoldersQueryDto } from "@/types/api/folders";
import type { ProjectsQueryDto } from "@/types/api/projects";
import type { UseProjectsFiltersResult } from "./useProjectsList";

export type ProjectsSelection = {
  isGlobal: boolean;
  projectsQuery: ProjectsQueryDto;
  /** `null` — папки не запрашиваются (глобальная выборка). */
  foldersQuery: FoldersQueryDto | null;
};

function toFolderSort(sortBy: ProjectsQueryDto["sortBy"]): FolderSortBy | null {
  return sortBy === "name" || sortBy === "description" ? sortBy : null;
}

/** Действующая выборка: глобальная — только проекты каталога, локальная — папки и проекты уровня. */
export function useProjectsSelection(
  filters: Pick<UseProjectsFiltersResult, "appliedQuery" | "isGlobalSelection">,
  folderId: string | null,
): ProjectsSelection {
  const { appliedQuery, isGlobalSelection } = filters;
  return useMemo(() => {
    if (isGlobalSelection) {
      return {
        isGlobal: true,
        projectsQuery: { ...appliedQuery, folderId: null },
        foldersQuery: null,
      };
    }
    const folderSortBy = toFolderSort(appliedQuery.sortBy);
    return {
      isGlobal: false,
      projectsQuery: { ...appliedQuery, folderId },
      foldersQuery: {
        parentId: folderId,
        name: appliedQuery.name,
        description: appliedQuery.description,
        sortBy: folderSortBy,
        sortDir: folderSortBy ? appliedQuery.sortDir : null,
      },
    };
  }, [appliedQuery, folderId, isGlobalSelection]);
}
