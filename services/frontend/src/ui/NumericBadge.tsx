"use client";

import { Badge } from "antd";
import type { NumericBadgeProps } from "@/types/ui/primitives";

export function NumericBadge({ count, children }: NumericBadgeProps) {
  return (
    <Badge count={count} size="small" offset={[-4, 4]} overflowCount={99}>
      <span data-testid="numeric-badge-anchor">{children}</span>
    </Badge>
  );
}
