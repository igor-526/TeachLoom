export type StudentGroupCardDto = {
  id: string;
  name: string;
  comment: string;
  [key: string]: unknown;
};

export type StudentGroupDetailDto = StudentGroupCardDto & {
  student_ids: string[];
};

export type StudentGroupWriteRequestDto = {
  name: string;
  comment: string;
  student_ids: string[];
};

export type StudentGroupDeleteResponseDto = {
  status: "ok";
};
