import type { StudentCardDto } from "../api/students";

export type StudentsTableRow =
  | {
      kind: "group";
      key: string;
      groupId: string | null;
      name: string;
      count: number;
    }
  | {
      kind: "student";
      key: string;
      groupId: string | null;
      student: StudentCardDto;
    };

export type StudentFormValues = {
  last_name: string;
  first_name: string;
  middle_name: string;
  comment: string;
  group_ids: string[];
};

export type StudentFormErrors = Partial<
  Record<"last_name" | "first_name" | "middle_name" | "comment", string>
>;

export type StudentGroupFormValues = {
  name: string;
  comment: string;
};

export type StudentGroupFormErrors = Partial<Record<"name" | "comment", string>>;

export type StudentModalState =
  | { kind: "student"; mode: "create" }
  | { kind: "student"; mode: "edit"; id: string }
  | { kind: "group"; mode: "create" }
  | { kind: "group"; mode: "edit"; id: string };

export type GroupMembersPanel = "in" | "out";
