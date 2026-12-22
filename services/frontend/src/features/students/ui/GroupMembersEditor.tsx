"use client";

import { ArrowLeftOutlined, ArrowRightOutlined, SearchOutlined } from "@ant-design/icons";
import { Button, Input, Tooltip, Typography, theme } from "antd";
import type { CSSProperties, DragEvent } from "react";
import { formatStudentName } from "@/lib/studentName";
import type { StudentCardDto } from "@/types/api/students";
import type { GroupMembersPanel } from "@/types/ui/studentsTable";
import type { UseGroupMembersResult } from "../hooks/useGroupMembers";
import { STUDENTS_SEARCH_MAX_LENGTH } from "../services/students";
import "./students.css";

type PanelConfig = {
  panel: GroupMembersPanel;
  title: string;
  moveLabel: string;
  moveIcon: typeof ArrowRightOutlined;
};

const PANELS: PanelConfig[] = [
  {
    panel: "in",
    title: "В группе",
    moveLabel: "Исключить из группы",
    moveIcon: ArrowRightOutlined,
  },
  {
    panel: "out",
    title: "Не в группе",
    moveLabel: "Добавить в группу",
    moveIcon: ArrowLeftOutlined,
  },
];

export function GroupMembersEditor({ members }: { members: UseGroupMembersResult }) {
  const { token } = theme.useToken();
  const style = {
    "--students-panel-border": token.colorBorderSecondary,
    "--students-drop-bg": token.colorPrimaryBg,
    "--students-drop-border": token.colorPrimary,
  } as CSSProperties;

  const panelData = (panel: GroupMembersPanel): [StudentCardDto[], number] =>
    panel === "in"
      ? [members.inGroup, members.inCount]
      : [members.outGroup, members.outCount];

  const isDropTarget = (panel: GroupMembersPanel) =>
    members.draggingFrom !== null && members.draggingFrom !== panel;

  const allowDrop = (event: DragEvent<HTMLElement>, panel: GroupMembersPanel) => {
    if (isDropTarget(panel)) {
      event.preventDefault();
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = "move";
      }
    }
  };

  return (
    <div style={style}>
      <Input
        allowClear
        aria-label="Поиск в составе"
        placeholder="Поиск по ФИО"
        prefix={<SearchOutlined />}
        maxLength={STUDENTS_SEARCH_MAX_LENGTH}
        value={members.search}
        onChange={(event) => members.setSearch(event.target.value)}
        style={{ marginBottom: 12 }}
      />
      <div className="student-members">
        {PANELS.map(({ panel, title, moveLabel, moveIcon: MoveIcon }) => {
          const [students, count] = panelData(panel);
          const target = panel === "in" ? "out" : "in";
          const className = isDropTarget(panel)
            ? "student-members__panel student-members__panel--drop-target"
            : "student-members__panel";
          return (
            <section
              key={panel}
              className={className}
              aria-label={title}
              data-testid={`student-members-${panel}`}
              onDragOver={(event) => allowDrop(event, panel)}
              onDragEnter={(event) => allowDrop(event, panel)}
              onDrop={(event) => {
                event.preventDefault();
                members.dropOn(panel);
              }}
            >
              <div className="student-members__title">
                {title} ({count})
              </div>
              <ul className="student-members__list">
                {students.map((student) => {
                  const name = formatStudentName(student);
                  const itemClass =
                    members.draggingId === student.id
                      ? "student-members__item student-members__item--dragging"
                      : "student-members__item";
                  return (
                    <li
                      key={student.id}
                      className={itemClass}
                      draggable
                      onDragStart={(event) => {
                        if (event.dataTransfer) {
                          event.dataTransfer.effectAllowed = "move";
                          event.dataTransfer.setData("text/plain", student.id);
                        }
                        members.startDrag(student.id);
                      }}
                      onDragEnd={members.endDrag}
                    >
                      <span>{name}</span>
                      <Tooltip title={moveLabel}>
                        <Button
                          type="text"
                          size="small"
                          icon={<MoveIcon />}
                          aria-label={`${moveLabel}: ${name}`}
                          onClick={() => members.move(student.id, target)}
                        />
                      </Tooltip>
                    </li>
                  );
                })}
                {students.length === 0 ? (
                  <li className="student-members__empty">
                    <Typography.Text type="secondary">Нет учеников</Typography.Text>
                  </li>
                ) : null}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
