import type { SortDir } from "./projects";

export type FolderSortBy = "name" | "description";

export type FolderAction = "move" | "copy" | "delete";

export type FolderCardDto = {
  id: string;
  name: string;
  description: string;
  parent_id: string | null;
  created_at: string;
  updated_at: string;
  [key: string]: unknown;
};

export type FolderDetailDto = FolderCardDto & {
  path: FolderCardDto[];
};

export type FoldersQueryDto = {
  parentId?: string | null;
  name?: string;
  description?: string;
  sortBy?: FolderSortBy | null;
  sortDir?: SortDir | null;
};

export type FolderCreateRequestDto = {
  name: string;
  description: string;
  parent_id: string | null;
};

export type FolderUpdateRequestDto = {
  name: string;
  description: string;
};

export type FolderActionsBlockDto = {
  action: FolderAction;
  source_ids: string[];
  target_id: string | null;
};

export type FolderActionsRequestDto = {
  source_folder_id: string | null;
  folders?: FolderActionsBlockDto | null;
  projects?: FolderActionsBlockDto | null;
};

export type FolderActionsResponseDto = {
  status: "ok";
};
