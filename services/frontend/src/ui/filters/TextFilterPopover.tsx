"use client";

import { Button, Input, Popover, Space } from "antd";
import { FilterOutlined } from "@ant-design/icons";
import { useState } from "react";
import type { TextFilterPopoverProps } from "@/types/ui/filters";
import { filterIconColor, isTextFilterActive } from "./filterTrigger";

export function TextFilterPopover({
  value,
  defaultValue = "",
  onChange,
  placeholder = "Поиск",
  trigger,
}: TextFilterPopoverProps) {
  const controlled = value !== undefined;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(defaultValue);
  const current = controlled ? value : draft;
  const active = isTextFilterActive(current);
  const iconColor = filterIconColor(active);

  const content = (
    <Space orientation="vertical" style={{ width: 220 }}>
      <Input
        aria-label="text-filter-input"
        placeholder={placeholder}
        value={current}
        onChange={(e) => {
          const next = e.target.value;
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
          aria-label="text-filter"
          data-active={active ? "true" : "false"}
          style={{ color: iconColor }}
        />
      )}
    </Popover>
  );
}
