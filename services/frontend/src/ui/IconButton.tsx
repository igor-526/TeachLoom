"use client";

import { Button, Tooltip } from "antd";
import type { IconButtonProps } from "@/types/ui/primitives";

export function IconButton({ tooltip, icon, ...rest }: IconButtonProps) {
  return (
    <Tooltip title={tooltip}>
      <Button type="text" icon={icon} aria-label={tooltip} {...rest} />
    </Tooltip>
  );
}
