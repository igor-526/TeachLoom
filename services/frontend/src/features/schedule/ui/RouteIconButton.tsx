"use client";

import { useRouter } from "next/navigation";
import type { MouseEvent, ReactNode } from "react";
import { IconButton } from "@/ui";

type RouteIconButtonProps = {
  tooltip: string;
  icon: ReactNode;
  href: string;
};

/**
 * Кнопка-ссылка между экранами расписания: обычный клик — переход без перезагрузки
 * страницы (`router.push`, не `history.back()`), модифицированный остаётся обычной ссылкой.
 */
export function RouteIconButton({ tooltip, icon, href }: RouteIconButtonProps) {
  const router = useRouter();

  const handleClick = (event: MouseEvent<HTMLElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    router.push(href);
  };

  return <IconButton tooltip={tooltip} icon={icon} href={href} onClick={handleClick} />;
}
