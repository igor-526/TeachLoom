"use client";

import { FilterOutlined, PlusOutlined, SearchOutlined } from "@ant-design/icons";
import { Alert, Button, Dropdown, Input, Space, Tooltip } from "antd";
import { useCallback, useMemo, useState } from "react";
import type { StudentModalState } from "@/types/ui/studentsTable";
import { TableViewLayout } from "@/ui";
import { useStudentsTree } from "../hooks/useStudentsTree";
import { STUDENTS_SEARCH_MAX_LENGTH, buildStudentsTreeRows } from "../services/students";
import { StudentFormModal } from "./StudentFormModal";
import { StudentGroupFormModal } from "./StudentGroupFormModal";
import { StudentsTable } from "./StudentsTable";

export function StudentsScreen() {
  const tree = useStudentsTree();
  const [modal, setModal] = useState<StudentModalState | null>(null);
  const rows = useMemo(() => buildStudentsTreeRows(tree.sections), [tree.sections]);

  const closeModal = useCallback(() => {
    setModal(null);
  }, []);

  const handleChanged = useCallback(() => {
    setModal(null);
    tree.reload();
  }, [tree]);

  const studentModal = modal?.kind === "student" ? modal : null;
  const groupModal = modal?.kind === "group" ? modal : null;

  return (
    <>
      <TableViewLayout
        toolbar={
          <>
            <Input
              allowClear
              aria-label="Поиск по ФИО"
              placeholder="Поиск по ФИО"
              prefix={<SearchOutlined />}
              maxLength={STUDENTS_SEARCH_MAX_LENGTH}
              value={tree.search}
              onChange={(event) => tree.setSearch(event.target.value)}
              style={{ maxWidth: 360 }}
            />
            <Space size="small" data-testid="students-toolbar-actions">
              <Tooltip title="Сбросить все фильтры">
                <Button
                  danger
                  variant="outlined"
                  icon={<FilterOutlined />}
                  disabled={!tree.search.trim()}
                  onClick={tree.reset}
                >
                  Сбросить
                </Button>
              </Tooltip>
              <Dropdown
                trigger={["click"]}
                menu={{
                  items: [
                    { key: "student", label: "Ученик" },
                    { key: "group", label: "Группа" },
                  ],
                  onClick: ({ key }) =>
                    setModal({
                      kind: key === "group" ? "group" : "student",
                      mode: "create",
                    }),
                }}
              >
                <Button type="primary" icon={<PlusOutlined />} aria-label="Добавить" />
              </Dropdown>
            </Space>
          </>
        }
      >
        {tree.error ? (
          <div style={{ padding: "12px 16px 0", flexShrink: 0 }}>
            <Alert
              type="error"
              showIcon
              title={tree.error}
              action={
                <Button size="small" onClick={tree.reload}>
                  Повторить
                </Button>
              }
            />
          </div>
        ) : null}
        <StudentsTable
          rows={rows}
          loading={tree.loading}
          onOpenGroup={(id) => setModal({ kind: "group", mode: "edit", id })}
          onOpenStudent={(student) =>
            setModal({ kind: "student", mode: "edit", id: student.id })
          }
        />
      </TableViewLayout>

      <StudentFormModal
        open={studentModal !== null}
        studentId={studentModal?.mode === "edit" ? studentModal.id : null}
        onClose={closeModal}
        onChanged={handleChanged}
      />
      <StudentGroupFormModal
        open={groupModal !== null}
        groupId={groupModal?.mode === "edit" ? groupModal.id : null}
        onClose={closeModal}
        onChanged={handleChanged}
      />
    </>
  );
}
