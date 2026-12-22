"use client";

import { Button, Space } from "antd";
import type { CalendarColorDto } from "@/types/api/calendarStatuses";

type ColorButtonsProps = {
  id?: string;
  value?: string;
  onChange?: (code: string) => void;
  palette: CalendarColorDto[];
};

/** Выбор цвета статуса для Form.Item: одна строка кнопок равной ширины в порядке палитры. */
export function ColorButtons({ id, value, onChange, palette }: ColorButtonsProps) {
  return (
    <div id={id} role="group" aria-label="Цвет">
      <Space.Compact block>
        {palette.map((swatch) => {
          const active = swatch.code === value;
          return (
            <Button
              key={swatch.code}
              className="status-colors__button"
              aria-pressed={active}
              // Инлайновые цвета перекрывают перекраску в цвет темы при наведении.
              style={{
                borderColor: swatch.color,
                backgroundColor: active ? swatch.color : "transparent",
                color: active ? swatch.contrast_color : swatch.color,
              }}
              onClick={() => onChange?.(swatch.code)}
            >
              {swatch.name}
            </Button>
          );
        })}
      </Space.Compact>
    </div>
  );
}
