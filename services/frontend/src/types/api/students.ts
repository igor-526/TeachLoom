export type StudentCardDto = {
  id: string;
  last_name: string;
  first_name: string;
  middle_name: string;
  comment: string;
  [key: string]: unknown;
};

export type StudentDetailDto = StudentCardDto & {
  group_ids: string[];
};

export type StudentWriteRequestDto = {
  last_name: string;
  first_name: string;
  middle_name: string;
  comment: string;
  group_ids: string[];
};

export type StudentTreeSectionDto = {
  group_id: string | null;
  name: string;
  students: StudentCardDto[];
  [key: string]: unknown;
};

export type StudentDeleteResponseDto = {
  status: "ok";
};
