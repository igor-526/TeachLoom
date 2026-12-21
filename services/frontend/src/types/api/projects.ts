export type ProjectLanguage = "" | "EN" | "CN";

export type ProjectSortBy = "language" | "name" | "description";

export type SortDir = "asc" | "desc";

export type ProjectsQueryDto = {
  folderId?: string | null;
  languages?: ProjectLanguage[];
  name?: string;
  description?: string;
  sortBy?: ProjectSortBy | null;
  sortDir?: SortDir | null;
};

export type ProjectChangeDto = {
  dt: string;
  description: string;
  [key: string]: unknown;
};

export type ProjectCardDto = {
  project_name: string;
  presentation_url: string;
  language: ProjectLanguage;
  name: string;
  description: string;
  created_at: string;
  updated_at: string;
  [key: string]: unknown;
};

export type ProjectDetailDto = ProjectCardDto & {
  changes: ProjectChangeDto[];
};
