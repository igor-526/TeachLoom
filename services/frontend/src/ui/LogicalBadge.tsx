"use client";

import type { CSSProperties } from "react";
import type { LogicalBadgeProps } from "@/types/ui/primitives";

const baseStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  borderRadius: 6,
  padding: 4,
  lineHeight: 1,
  borderStyle: "solid",
  borderWidth: 1,
};

export function LogicalBadge({ active, children }: LogicalBadgeProps) {
  return (
    <span
      data-testid="logical-badge"
      data-active={active ? "true" : "false"}
      style={{
        ...baseStyle,
        borderColor: active ? "#1677ff" : "#d9d9d9",
        color: active ? "#1677ff" : "inherit",
      }}
    >
      {children}
    </span>
  );
}
