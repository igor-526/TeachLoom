"use client";

import { Alert, App, Button, Flex, Form, Input, Modal, Spin } from "antd";
import { useState, type ReactNode } from "react";
import type {
  StudentGroupDetailDto,
  StudentGroupWriteRequestDto,
} from "@/types/api/studentGroups";
import type { StudentCardDto } from "@/types/api/students";
import type {
  StudentGroupFormErrors,
  StudentGroupFormValues,
} from "@/types/ui/studentsTable";
import { useGroupMembers } from "../hooks/useGroupMembers";
import { useStudentGroupEditor } from "../hooks/useStudentGroupEditor";
import {
  STUDENT_GROUP_COMMENT_MAX_LENGTH,
  STUDENT_GROUP_NAME_MAX_LENGTH,
  validateStudentGroupForm,
} from "../services/studentGroups";
import { resolveStudentsErrorMessage } from "../services/students";
import { GroupMembersEditor } from "./GroupMembersEditor";

const MODAL_WIDTH = 880;

type StudentGroupFormModalProps = {
  open: boolean;
  groupId: string | null;
  onClose: () => void;
  /** Группа создана, изменена или удалена, либо уже не существует. */
  onChanged: () => void;
};

type StudentGroupFormBodyProps = {
  group: StudentGroupDetailDto | null;
  students: StudentCardDto[];
  onClose: () => void;
  onChanged: () => void;
  save: (payload: StudentGroupWriteRequestDto) => Promise<StudentGroupDetailDto>;
  remove: () => Promise<void>;
};

function StudentGroupFormBody({
  group,
  students,
  onClose,
  onChanged,
  save,
  remove,
}: StudentGroupFormBodyProps) {
  const { message, modal } = App.useApp();
  const [values, setValues] = useState<StudentGroupFormValues>({
    name: group?.name ?? "",
    comment: group?.comment ?? "",
  });
  const members = useGroupMembers(students, group?.student_ids ?? []);
  const [errors, setErrors] = useState<StudentGroupFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const change = (field: keyof StudentGroupFormValues, value: string) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const handleSubmit = async () => {
    const validation = validateStudentGroupForm(values);
    if (!validation.ok) {
      setErrors(validation.errors);
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const saved = await save({
        ...validation.values,
        student_ids: members.studentIds(),
      });
      message.success(`Группа «${saved.name}» ${group ? "сохранена" : "создана"}`);
      onChanged();
    } catch (err: unknown) {
      setSubmitError(resolveStudentsErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = () => {
    if (!group) {
      return;
    }
    modal.confirm({
      title: `Удалить группу «${group.name}»?`,
      content: "Ученики останутся в базе.",
      okText: "Удалить",
      okButtonProps: { danger: true },
      cancelText: "Отмена",
      onOk: async () => {
        setSubmitError(null);
        try {
          await remove();
          message.success(`Группа «${group.name}» удалена`);
          onChanged();
        } catch (err: unknown) {
          setSubmitError(resolveStudentsErrorMessage(err));
        }
      },
    });
  };

  return (
    <Form layout="vertical" onFinish={() => void handleSubmit()}>
      {submitError ? (
        <Alert type="error" showIcon title={submitError} style={{ marginBottom: 16 }} />
      ) : null}

      <Form.Item
        label="Наименование"
        htmlFor="student-group-form-name"
        required
        validateStatus={errors.name ? "error" : undefined}
        help={errors.name}
      >
        <Input
          id="student-group-form-name"
          autoFocus
          value={values.name}
          onChange={(event) => change("name", event.target.value)}
          showCount={{
            formatter: ({ count }) => `${count} / ${STUDENT_GROUP_NAME_MAX_LENGTH}`,
          }}
        />
      </Form.Item>

      <Form.Item
        label="Комментарий"
        htmlFor="student-group-form-comment"
        validateStatus={errors.comment ? "error" : undefined}
        help={errors.comment}
      >
        <Input.TextArea
          id="student-group-form-comment"
          autoSize={{ minRows: 2, maxRows: 4 }}
          value={values.comment}
          onChange={(event) => change("comment", event.target.value)}
          showCount={{
            formatter: ({ count }) => `${count} / ${STUDENT_GROUP_COMMENT_MAX_LENGTH}`,
          }}
        />
      </Form.Item>

      <Form.Item label="Состав">
        <GroupMembersEditor members={members} />
      </Form.Item>

      <Flex justify="space-between" gap={8}>
        <div>
          {group ? (
            <Button danger onClick={handleDelete} disabled={submitting}>
              Удалить
            </Button>
          ) : null}
        </div>
        <Flex gap={8}>
          <Button onClick={onClose} disabled={submitting}>
            Отмена
          </Button>
          <Button type="primary" htmlType="submit" loading={submitting}>
            {group ? "Сохранить" : "Создать"}
          </Button>
        </Flex>
      </Flex>
    </Form>
  );
}

export function StudentGroupFormModal({
  open,
  groupId,
  onClose,
  onChanged,
}: StudentGroupFormModalProps) {
  const [wasOpen, setWasOpen] = useState(open);
  const [sessionKey, setSessionKey] = useState(0);

  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setSessionKey((prev) => prev + 1);
    }
  }

  const editor = useStudentGroupEditor(groupId, sessionKey, open);
  const close = editor.notFound ? onChanged : onClose;

  let content: ReactNode;
  if (editor.loading) {
    content = (
      <Flex justify="center" style={{ padding: 24 }}>
        <Spin />
      </Flex>
    );
  } else if (editor.error) {
    content = (
      <>
        <Alert type="error" showIcon title={editor.error} style={{ marginBottom: 16 }} />
        <Flex justify="end">
          <Button onClick={close}>Закрыть</Button>
        </Flex>
      </>
    );
  } else {
    content = (
      <StudentGroupFormBody
        key={sessionKey}
        group={editor.group}
        students={editor.students}
        onClose={onClose}
        onChanged={onChanged}
        save={editor.save}
        remove={editor.remove}
      />
    );
  }

  return (
    <Modal
      open={open}
      width={MODAL_WIDTH}
      title={groupId === null ? "Новая группа" : "Группа"}
      onCancel={close}
      footer={null}
      destroyOnHidden
    >
      {content}
    </Modal>
  );
}
