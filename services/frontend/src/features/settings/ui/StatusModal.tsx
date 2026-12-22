"use client";

import { DeleteOutlined } from "@ant-design/icons";
import { App, Button, Flex, Form, Input, Modal } from "antd";
import type { CalendarColorDto, CalendarStatusDto, SaveCalendarStatusDto } from "@/types/api/calendarStatuses";
import { ColorButtons } from "./ColorButtons";

type StatusModalProps = {
  status: CalendarStatusDto | null;
  palette: CalendarColorDto[];
  saving: boolean;
  onClose: () => void;
  onSubmit: (status: SaveCalendarStatusDto | null) => Promise<void>;
};

export function StatusModal({ status, palette, saving, onClose, onSubmit }: StatusModalProps) {
  const { modal } = App.useApp();
  const [form] = Form.useForm<SaveCalendarStatusDto>();

  function confirmRemoval() {
    modal.confirm({
      title: "Удалить статус?",
      content: "Статус будет снят со всех занятий во всех воркспейсах. Занятия сохранятся.",
      okText: "Удалить",
      okButtonProps: { danger: true },
      cancelText: "Отмена",
      onOk: () => onSubmit(null),
    });
  }

  return (
    <Modal
      open
      title={status ? "Изменить статус" : "Добавить статус"}
      onCancel={onClose}
      closable={!saving}
      keyboard={!saving}
      mask={{ closable: !saving }}
      footer={
        <Flex gap="small" justify="end">
          {status && (
            <Button
              style={{ marginRight: "auto" }}
              icon={<DeleteOutlined />}
              danger
              disabled={saving}
              onClick={confirmRemoval}
            >
              Удалить
            </Button>
          )}
          <Button disabled={saving} onClick={onClose}>Отмена</Button>
          <Button type="primary" loading={saving} onClick={() => form.submit()}>Сохранить</Button>
        </Flex>
      }
    >
      <Form
        layout="vertical"
        disabled={saving}
        form={form}
        initialValues={status ?? { color: palette[0].code }}
        onFinish={({ name, color }) => onSubmit({ id: status?.id, name: name.trim(), color })}
      >
        <Form.Item label="Название" name="name" rules={[
          { required: true, whitespace: true, message: "Введите название" },
        ]}>
          <Input maxLength={50} autoFocus />
        </Form.Item>
        <Form.Item label="Цвет" name="color">
          <ColorButtons palette={palette} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
