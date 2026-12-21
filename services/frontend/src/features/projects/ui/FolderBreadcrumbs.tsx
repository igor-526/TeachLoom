"use client";

import { Breadcrumb, theme, Tooltip } from "antd";
import Link from "next/link";
import type { ReactNode } from "react";
import { truncateText } from "@/lib/text";
import type { ProjectsDropTarget } from "@/types/ui/projectsTable";
import type { UseProjectsDragAndDropResult } from "../hooks/useProjectsDragAndDrop";

const CRUMB_MAX_LENGTH = 32;

export type FolderCrumb = ProjectsDropTarget & {
  /** `null` — текущий уровень, показывается текстом. */
  href: string | null;
};

type FolderBreadcrumbsProps = {
  crumbs: FolderCrumb[];
  dnd: UseProjectsDragAndDropResult;
};

function crumbLabel(title: string): ReactNode {
  const { text, truncated } = truncateText(title, CRUMB_MAX_LENGTH);
  return truncated ? <Tooltip title={title}>{text}</Tooltip> : text;
}

export function FolderBreadcrumbs({ crumbs, dnd }: FolderBreadcrumbsProps) {
  const { token } = theme.useToken();

  return (
    <Breadcrumb
      aria-label="Путь к папке"
      style={{ fontSize: token.fontSizeHeading4, minWidth: 0 }}
      items={crumbs.map((crumb) => {
        if (crumb.href === null) {
          return {
            key: crumb.key,
            title: (
              <span
                data-testid={crumb.key}
                aria-current="page"
                style={{ color: token.colorText, fontWeight: 600 }}
              >
                {crumbLabel(crumb.title)}
              </span>
            ),
          };
        }
        const isOver = dnd.overKey === crumb.key;
        return {
          key: crumb.key,
          title: (
            <span
              data-testid={crumb.key}
              className={isOver ? "projects-crumb--drop-target" : undefined}
              style={{
                display: "inline-block",
                padding: "0 4px",
                borderRadius: token.borderRadiusSM,
                background: isOver ? token.colorPrimaryBg : undefined,
                outline: isOver ? `2px solid ${token.colorPrimary}` : undefined,
              }}
              {...dnd.targetProps(crumb)}
            >
              <Link href={crumb.href}>{crumbLabel(crumb.title)}</Link>
            </span>
          ),
        };
      })}
    />
  );
}
