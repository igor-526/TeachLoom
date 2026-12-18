"use client";

import type { TableViewLayoutProps } from "@/types/ui/primitives";
import "./table-view-layout.css";

export function TableViewLayout({
  toolbar,
  children,
  className,
}: TableViewLayoutProps) {
  const rootClassName = className ? `table-view ${className}` : "table-view";

  return (
    <div className={rootClassName} data-testid="table-view">
      {toolbar ? (
        <div className="table-view__toolbar" data-testid="table-view-toolbar">
          {toolbar}
        </div>
      ) : null}
      <div className="table-view__body" data-testid="table-view-body">
        {children}
      </div>
    </div>
  );
}
