export type CreateProjectAccessRequestDto = {
  name: string | null;
  duration_hours: number | null;
};

export type ProjectAccessDto = {
  id: string;
  project_name: string;
  name: string | null;
  url: string;
  created_at: string;
  expires_at: string | null;
};

export type ProjectAccessActionDto = {
  status: "ok";
};

export type TeacherEntryResponseDto = {
  url: string;
};
