export type ProjectChangeDto = {
  dt: string;
  description: string;
  [key: string]: unknown;
};

export type ProjectCardDto = {
  project_name: string;
  presentation_url: string;
  name: string;
  description: string;
  created_at: string;
  updated_at: string;
  [key: string]: unknown;
};

export type ProjectDetailDto = ProjectCardDto & {
  changes: ProjectChangeDto[];
};
