"use client";

import { Table, Typography, theme, type TableColumnsType } from "antd";
import type { CSSProperties, HTMLAttributes, KeyboardEvent } from "react";
import type { StudentCardDto } from "@/types/api/students";
import type { StudentsTableRow } from "@/types/ui/studentsTable";
import { formatStudentName } from "../services/students";
import "./students.css";

export const STUDENTS_NOT_FOUND_TEXT = "Ученики не найдены";

type StudentsTableProps = {
  rows: StudentsTableRow[];
  loading: boolean;
  onOpenGroup: (groupId: string) => void;
  onOpenStudent: (student: StudentCardDto) => void;
};

export function StudentsTable({
  rows,
  loading,
  onOpenGroup,
  onOpenStudent,
}: StudentsTableProps) {
  const { token } = theme.useToken();

  const columns: TableColumnsType<StudentsTableRow> = [
    {
      key: "name",
      render: (_value, row) =>
        row.kind === "group" ? (
          <span>
            <span className="students-group-name">{row.name}</span>{" "}
            <Typography.Text type="secondary" data-testid="students-group-count">
              ({row.count})
            </Typography.Text>
          </span>
        ) : (
          <div className="students-cell--student">{formatStudentName(row.student)}</div>
        ),
    },
  ];

  /** Обработчик открытия модалки строки; `null` — строка не открывается («Без группы»). */
  const rowOpener = (row: StudentsTableRow): (() => void) | null => {
    if (row.kind === "student") {
      return () => onOpenStudent(row.student);
    }
    const { groupId } = row;
    return groupId === null ? null : () => onOpenGroup(groupId);
  };

  const rowProps = (row: StudentsTableRow): HTMLAttributes<HTMLElement> => {
    const className = row.kind === "group" ? "students-row--group" : "students-row--student";
    const open = rowOpener(row);
    if (!open) {
      return { className };
    }
    return {
      className: `${className} students-row--clickable`,
      role: "button",
      tabIndex: 0,
      onClick: open,
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
        if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          open();
        }
      },
    };
  };

  return (
    <Table<StudentsTableRow>
      className="students-table"
      style={
        {
          "--students-group-bg": token.colorFillQuaternary,
          "--students-hover-bg": token.controlItemBgHover,
          "--students-focus-outline": token.colorPrimaryBorder,
        } as CSSProperties
      }
      rowKey="key"
      columns={columns}
      dataSource={rows}
      loading={loading}
      pagination={false}
      showHeader={false}
      scroll={{ y: "100%" }}
      locale={{ emptyText: STUDENTS_NOT_FOUND_TEXT }}
      onRow={rowProps}
    />
  );
}
