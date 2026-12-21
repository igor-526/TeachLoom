"use client";

import { Alert, Button, DatePicker, Empty, Modal, Space, Spin } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { useState } from "react";
import { useAccessSessions } from "../hooks/useAccessSessions";
import {
  defaultStatisticsPeriod,
  periodFromDates,
} from "../services/accessSessions";
import { AccessSessionsChart } from "./AccessSessionsChart";

const { RangePicker } = DatePicker;

type AccessStatisticsModalProps = {
  open: boolean;
  projectName: string | null;
  projectTitle?: string;
  onClose: () => void;
};

function AccessStatisticsContent({ projectName }: { projectName: string }) {
  const [period, setPeriod] = useState(() => defaultStatisticsPeriod());
  const { rows, loading, error, reload } = useAccessSessions(projectName, period);
  // Конец периода не включается: в выборе показываем последний календарный день.
  const pickerValue: [Dayjs, Dayjs] = [
    dayjs(period.from),
    dayjs(period.to).subtract(1, "day"),
  ];

  let body;
  if (loading) {
    body = (
      <div
        role="status"
        aria-label="Загрузка статистики"
        style={{ display: "flex", justifyContent: "center", padding: 48 }}
      >
        <Spin />
      </div>
    );
  } else if (error) {
    body = (
      <Alert
        type="error"
        showIcon
        title={error}
        action={
          <Button size="small" onClick={reload}>
            Повторить
          </Button>
        }
      />
    );
  } else if (rows.length === 0) {
    body = <Empty description="За выбранный период посещений нет" />;
  } else {
    body = <AccessSessionsChart rows={rows} period={period} />;
  }

  return (
    <Space orientation="vertical" size="middle" style={{ width: "100%" }}>
      <RangePicker
        aria-label="Период статистики"
        value={pickerValue}
        allowClear={false}
        format="DD.MM.YYYY"
        onChange={(dates) => {
          const [start, end] = dates ?? [];
          if (start && end) {
            setPeriod(periodFromDates(start.toDate(), end.toDate()));
          }
        }}
      />
      {body}
    </Space>
  );
}

export function AccessStatisticsModal({
  open,
  projectName,
  projectTitle,
  onClose,
}: AccessStatisticsModalProps) {
  return (
    <Modal
      open={open}
      title={projectTitle ? `Статистика: ${projectTitle}` : "Статистика"}
      width={960}
      footer={null}
      destroyOnHidden
      onCancel={onClose}
    >
      {projectName !== null ? (
        <AccessStatisticsContent projectName={projectName} />
      ) : null}
    </Modal>
  );
}
