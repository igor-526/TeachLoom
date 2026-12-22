"use client";

import {
  ClearOutlined,
  CopyOutlined,
  DeleteOutlined,
  LeftOutlined,
  PlayCircleOutlined,
  PlusSquareOutlined,
  RightOutlined,
  SwapOutlined,
} from "@ant-design/icons";
import { Dropdown } from "antd";
import type { CalendarTemplateWeekCardDto } from "@/types/api/calendarTemplateWeeks";
import { IconButton } from "@/ui";
import "./schedule.css";

type TemplateWeekControlsProps = {
  week: CalendarTemplateWeekCardDto;
  weeks: CalendarTemplateWeekCardDto[];
  /** Идёт загрузка или действие: изменяющие кнопки недоступны. */
  disabled: boolean;
  onOpenWeek: (position: number) => void;
  onAdd: () => void;
  onDuplicate: () => void;
  onSwap: (other: CalendarTemplateWeekCardDto) => void;
  onClear: () => void;
  onDelete: () => void;
  onApply: () => void;
};

/** «Неделя i из N» с переходами и действия с неделями цикла. */
export function TemplateWeekControls({
  week,
  weeks,
  disabled,
  onOpenWeek,
  onAdd,
  onDuplicate,
  onSwap,
  onClear,
  onDelete,
  onApply,
}: TemplateWeekControlsProps) {
  const total = weeks.length;
  const single = total <= 1;
  const others = weeks.filter((item) => item.id !== week.id);

  return (
    <div className="schedule-template-toolbar">
      <div className="schedule-template-week" data-testid="template-week-switcher">
        <IconButton
          tooltip="Предыдущая неделя цикла"
          icon={<LeftOutlined />}
          disabled={week.position <= 1}
          onClick={() => onOpenWeek(week.position - 1)}
        />
        <span className="schedule-template-week__label" data-testid="template-week-label">
          {`Неделя ${week.position} из ${total}`}
        </span>
        <IconButton
          tooltip="Следующая неделя цикла"
          icon={<RightOutlined />}
          disabled={week.position >= total}
          onClick={() => onOpenWeek(week.position + 1)}
        />
      </div>
      <div className="schedule-template-actions">
        <IconButton
          tooltip="Добавить неделю"
          icon={<PlusSquareOutlined />}
          disabled={disabled}
          onClick={onAdd}
        />
        <IconButton
          tooltip="Дублировать неделю"
          icon={<CopyOutlined />}
          disabled={disabled}
          onClick={onDuplicate}
        />
        <Dropdown
          trigger={["click"]}
          disabled={disabled || single}
          menu={{
            items: others.map((item) => ({
              key: item.id,
              label: `С неделей ${item.position}`,
            })),
            onClick: ({ key }) => {
              const other = others.find((item) => item.id === key);
              if (other) {
                onSwap(other);
              }
            },
          }}
        >
          <span className="schedule-template-actions__trigger">
            <IconButton
              tooltip="Поменять местами"
              icon={<SwapOutlined />}
              disabled={disabled || single}
            />
          </span>
        </Dropdown>
        <IconButton
          tooltip="Очистить неделю"
          danger
          icon={<ClearOutlined />}
          disabled={disabled}
          onClick={onClear}
        />
        <IconButton
          tooltip="Удалить неделю"
          danger
          icon={<DeleteOutlined />}
          disabled={disabled || single}
          onClick={onDelete}
        />
        <IconButton
          tooltip="Применить шаблон"
          icon={<PlayCircleOutlined />}
          disabled={disabled}
          onClick={onApply}
        />
      </div>
    </div>
  );
}
