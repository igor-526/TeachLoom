"use client";

import { Button, DatePicker, Popover, Space } from "antd";
import { FilterOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { useState } from "react";
import type { DateFilterPopoverProps, DateRangeFilterValue } from "@/types/ui/filters";
import { filterIconColor, isRangeFilterActive } from "./filterTrigger";

const { RangePicker } = DatePicker;

function toDayjsRange(
  value?: DateRangeFilterValue,
): [Dayjs | null, Dayjs | null] | null {
  if (!value?.from && !value?.to) return null;
  return [value?.from ? dayjs(value.from) : null, value?.to ? dayjs(value.to) : null];
}

export function DateFilterPopover({
  value,
  defaultValue,
  onChange,
  trigger,
}: DateFilterPopoverProps) {
  const controlled = value !== undefined;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DateRangeFilterValue>(defaultValue ?? {});
  const current = controlled ? value : draft;
  const active = isRangeFilterActive(current);
  const iconColor = filterIconColor(active);

  const content = (
    <Space orientation="vertical">
      <RangePicker
        aria-label="date-filter-range"
        placeholder={["От", "До"]}
        value={toDayjsRange(current)}
        allowEmpty={[true, true]}
        onCalendarChange={(dates) => {
          if (dates[0] && dates[1] && dates[0].isAfter(dates[1])) return;
          const next: DateRangeFilterValue = {
            from: dates?.[0] ? dates[0].format("YYYY-MM-DD") : null,
            to: dates?.[1] ? dates[1].format("YYYY-MM-DD") : null,
          };
          if (!controlled) setDraft(next);
          onChange?.(next);
        }}
      />
    </Space>
  );

  return (
    <Popover
      content={content}
      trigger="click"
      open={open}
      onOpenChange={setOpen}
    >
      {trigger ?? (
        <Button
          type="text"
          size="small"
          icon={<FilterOutlined style={{ color: iconColor }} />}
          aria-label="date-filter"
          data-active={active ? "true" : "false"}
          style={{ color: iconColor }}
        />
      )}
    </Popover>
  );
}
