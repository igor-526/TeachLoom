"use client";

import { Typography } from "antd";
import type { ReactNode } from "react";
import "./main-screen-layout.css";

export function MainScreenLayout({ children }: { children: ReactNode }) {
  return (
    <div className="main-screen" data-testid="main-screen">
      <header className="main-screen__top" data-testid="main-screen-top">
        <Typography.Title level={2} className="main-screen__title">
          TeachLoom
        </Typography.Title>
        <div
          className="main-screen__actions-slot"
          data-testid="main-screen-actions-slot"
          aria-hidden="true"
        />
      </header>

      <section
        className="main-screen__table-zone"
        data-testid="main-screen-table-zone"
        aria-label="Рабочая область"
      >
        {children}
      </section>
    </div>
  );
}
