"use client";

import { Button, Flex, Modal, Typography } from "antd";

export const MOVE_FROM_ROOT_HINT =
  "Из корня проект можно только скопировать — в корне видны все проекты";

type ProjectDropModalProps = {
  open: boolean;
  projectTitle: string;
  targetTitle: string;
  fromRoot: boolean;
  pending: boolean;
  onCopy: () => void;
  onMove: () => void;
  onCancel: () => void;
};

export function ProjectDropModal({
  open,
  projectTitle,
  targetTitle,
  fromRoot,
  pending,
  onCopy,
  onMove,
  onCancel,
}: ProjectDropModalProps) {
  return (
    <Modal
      open={open}
      title={`Проект «${projectTitle}» → «${targetTitle}»`}
      onCancel={onCancel}
      footer={null}
      destroyOnHidden
    >
      <Flex vertical gap={12}>
        <Typography.Paragraph style={{ margin: 0 }}>
          <b>Скопировать</b> — проект появится в папке «{targetTitle}» и
          останется в текущей папке.
        </Typography.Paragraph>
        <Typography.Paragraph style={{ margin: 0 }}>
          <b>Переместить</b> — проект появится в папке «{targetTitle}» и
          будет убран отсюда.
        </Typography.Paragraph>
        <Typography.Text type="secondary">
          В корне «Проекты» проект остаётся всегда.
        </Typography.Text>
        {fromRoot ? (
          <Typography.Text type="warning" data-testid="move-from-root-hint">
            {MOVE_FROM_ROOT_HINT}
          </Typography.Text>
        ) : null}
        <Flex justify="end" gap={8}>
          <Button onClick={onCancel} disabled={pending}>
            Отмена
          </Button>
          <Button onClick={onCopy} loading={pending}>
            Скопировать
          </Button>
          <Button
            type="primary"
            onClick={onMove}
            disabled={fromRoot || pending}
          >
            Переместить
          </Button>
        </Flex>
      </Flex>
    </Modal>
  );
}
