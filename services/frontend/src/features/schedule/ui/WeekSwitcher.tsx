"use client";

import { LeftOutlined, RightOutlined } from "@ant-design/icons";
import { DatePicker } from "antd";
import dayjs from "dayjs";
// Регистрирует локаль `ru` для панели DatePicker (неделя с понедельника), не меняя глобальную.
import "dayjs/locale/ru";
import { IconButton } from "@/ui";
import { formatWeekLabel, getWeekMonday, shiftWeek } from "../services/scheduleWeek";
import "./schedule.css";

type WeekSwitcherProps = {
  monday: Date;
  onChange: (monday: Date) => void;
};

export function WeekSwitcher({ monday, onChange }: WeekSwitcherProps) {
  return (
    <div className="schedule-week-switcher" data-testid="schedule-week-switcher">
      <IconButton
        tooltip="Предыдущая неделя"
        icon={<LeftOutlined />}
        onClick={() => onChange(shiftWeek(monday, -1))}
      />
      <DatePicker
        picker="week"
        aria-label="Неделя"
        className="schedule-week-switcher__picker"
        allowClear={false}
        inputReadOnly
        value={dayjs(monday)}
        format={(value) => formatWeekLabel(getWeekMonday(value.toDate()))}
        onChange={(value) => {
          if (value) {
            onChange(getWeekMonday(value.toDate()));
          }
        }}
      />
      <IconButton
        tooltip="Следующая неделя"
        icon={<RightOutlined />}
        onClick={() => onChange(shiftWeek(monday, 1))}
      />
    </div>
  );
}
