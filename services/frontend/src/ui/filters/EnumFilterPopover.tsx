"use client";

import { Button, Checkbox, Popover, Space } from "antd";
import { FilterOutlined } from "@ant-design/icons";
import { useState } from "react";
import type {
  EnumFilterPopoverProps,
  EnumFilterValue,
} from "@/types/ui/filters";
import { filterIconColor, isEnumFilterActive } from "./filterTrigger";

export function EnumFilterPopover({
  options,
  value,
  defaultValue = [],
  onChange,
  trigger,
  ariaLabel = "enum-filter",
}: EnumFilterPopoverProps) {
  const controlled = value !== undefined;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<EnumFilterValue>(defaultValue);
  const current = controlled ? value : draft;
  const active = isEnumFilterActive(current);
  const iconColor = filterIconColor(active);

  const content = (
    <Space orientation="vertical" style={{ width: 240 }}>
      <Checkbox.Group
        aria-label="enum-filter-select"
        options={options}
        value={current}
        onChange={(next) => {
          const values = next.map(String);
          if (!controlled) setDraft(values);
          onChange?.(values);
        }}
        style={{ display: "flex", flexDirection: "column", gap: 8 }}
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
          aria-label={ariaLabel}
          data-active={active ? "true" : "false"}
          style={{ color: iconColor }}
        />
      )}
    </Popover>
  );
}
