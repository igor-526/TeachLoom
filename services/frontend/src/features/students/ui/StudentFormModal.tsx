"use client";

import { Alert, App, Button, Flex, Form, Input, Modal, Select, Spin } from "antd";
import { useState, type ReactNode } from "react";
import type { StudentGroupCardDto } from "@/types/api/studentGroups";
import type { StudentDetailDto } from "@/types/api/students";
import type { StudentFormErrors, StudentFormValues } from "@/types/ui/studentsTable";
import { formatStudentName } from "@/lib/studentName";
import { useStudentEditor } from "../hooks/useStudentEditor";
import {
  STUDENT_COMMENT_MAX_LENGTH,
  STUDENT_NAME_MAX_LENGTH,
  resolveStudentsErrorMessage,
  validateStudentForm,
} from "../services/students";

const EMPTY_FORM: StudentFormValues = {
  last_name: "",
  first_name: "",
  middle_name: "",
  comment: "",
  group_ids: [],
};

type StudentFormModalProps = {
  open: boolean;
  studentId: string | null;
  onClose: () => void;
  /** Ученик создан, изменён или удалён, либо уже не существует. */
  onChanged: () => void;
};

type StudentFormBodyProps = {
  student: StudentDetailDto | null;
  groups: StudentGroupCardDto[];
  onClose: () => void;
  onChanged: () => void;
  save: (values: StudentFormValues) => Promise<StudentDetailDto>;
  remove: () => Promise<void>;
};

type NameField = "last_name" | "first_name" | "middle_name";

const NAME_FIELDS: Array<{ field: NameField; label: string; required: boolean }> = [
  { field: "last_name", label: "Фамилия", required: false },
  { field: "first_name", label: "Имя", required: true },
  { field: "middle_name", label: "Отчество", required: false },
];

function StudentFormBody({
  student,
  groups,
  onClose,
  onChanged,
  save,
  remove,
}: StudentFormBodyProps) {
  const { message, modal } = App.useApp();
  const [values, setValues] = useState<StudentFormValues>(() =>
    student
      ? {
          last_name: student.last_name,
          first_name: student.first_name,
          middle_name: student.middle_name,
          comment: student.comment,
          group_ids: student.group_ids,
        }
      : EMPTY_FORM,
  );
  const [errors, setErrors] = useState<StudentFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const change = <K extends keyof StudentFormValues>(
    field: K,
    value: StudentFormValues[K],
  ) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const handleSubmit = async () => {
    const validation = validateStudentForm(values);
    if (!validation.ok) {
      setErrors(validation.errors);
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const saved = await save(validation.values);
      message.success(
        `Ученик «${formatStudentName(saved)}» ${student ? "сохранён" : "создан"}`,
      );
      onChanged();
    } catch (err: unknown) {
      setSubmitError(resolveStudentsErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = () => {
    if (!student) {
      return;
    }
    const name = formatStudentName(student);
    modal.confirm({
      title: `Удалить ученика «${name}»?`,
      content: "Он будет исключён из всех групп.",
      okText: "Удалить",
      okButtonProps: { danger: true },
      cancelText: "Отмена",
      onOk: async () => {
        setSubmitError(null);
        try {
          await remove();
          message.success(`Ученик «${name}» удалён`);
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

      {NAME_FIELDS.map(({ field, label, required }) => (
        <Form.Item
          key={field}
          label={label}
          htmlFor={`student-form-${field}`}
          required={required}
          validateStatus={errors[field] ? "error" : undefined}
          help={errors[field]}
        >
          <Input
            id={`student-form-${field}`}
            autoFocus={field === "last_name"}
            value={values[field]}
            onChange={(event) => change(field, event.target.value)}
            showCount={{
              formatter: ({ count }) => `${count} / ${STUDENT_NAME_MAX_LENGTH}`,
            }}
          />
        </Form.Item>
      ))}

      <Form.Item
        label="Комментарий"
        htmlFor="student-form-comment"
        validateStatus={errors.comment ? "error" : undefined}
        help={errors.comment}
      >
        <Input.TextArea
          id="student-form-comment"
          autoSize={{ minRows: 2, maxRows: 6 }}
          value={values.comment}
          onChange={(event) => change("comment", event.target.value)}
          showCount={{
            formatter: ({ count }) => `${count} / ${STUDENT_COMMENT_MAX_LENGTH}`,
          }}
        />
      </Form.Item>

      <Form.Item label="Группы" htmlFor="student-form-groups">
        <Select
          id="student-form-groups"
          mode="multiple"
          allowClear
          placeholder="Без группы"
          optionFilterProp="label"
          value={values.group_ids}
          options={groups.map((group) => ({ value: group.id, label: group.name }))}
          onChange={(groupIds: string[]) => change("group_ids", groupIds)}
        />
      </Form.Item>

      <Flex justify="space-between" gap={8}>
        <div>
          {student ? (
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
            {student ? "Сохранить" : "Создать"}
          </Button>
        </Flex>
      </Flex>
    </Form>
  );
}

export function StudentFormModal({
  open,
  studentId,
  onClose,
  onChanged,
}: StudentFormModalProps) {
  const [wasOpen, setWasOpen] = useState(open);
  const [sessionKey, setSessionKey] = useState(0);

  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setSessionKey((prev) => prev + 1);
    }
  }

  const editor = useStudentEditor(studentId, sessionKey, open);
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
      <StudentFormBody
        key={sessionKey}
        student={editor.student}
        groups={editor.groups}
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
      title={studentId === null ? "Новый ученик" : "Ученик"}
      onCancel={close}
      footer={null}
      destroyOnHidden
    >
      {content}
    </Modal>
  );
}
