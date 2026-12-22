"use client";

import { CalendarOutlined, ProjectOutlined, SettingOutlined, TeamOutlined } from "@ant-design/icons";
import { Layout, Menu, type MenuProps } from "antd";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import "./main-screen-layout.css";

const { Header, Content } = Layout;

// Ширина логотипа — по пропорции viewBox logo_full.svg (1990:460).
const LOGO_HEIGHT = 32;
const LOGO_WIDTH = Math.round((LOGO_HEIGHT * 1990) / 460);

const NAV_ITEMS: MenuProps["items"] = [
  {
    key: "projects",
    icon: <ProjectOutlined />,
    label: <Link href="/">Проекты</Link>,
  },
  {
    key: "schedule",
    icon: <CalendarOutlined />,
    label: <Link href="/schedule">Расписание</Link>,
  },
  {
    key: "students",
    icon: <TeamOutlined />,
    label: <Link href="/students">Ученики</Link>,
  },
  {
    key: "settings",
    icon: <SettingOutlined />,
    label: <Link href="/settings">Настройки</Link>,
  },
];

function isSection(pathname: string | null, section: string): boolean {
  return pathname === section || Boolean(pathname?.startsWith(`${section}/`));
}

function resolveSelectedKeys(pathname: string | null): string[] {
  if (isSection(pathname, "/settings")) {
    return ["settings"];
  }
  if (isSection(pathname, "/students")) {
    return ["students"];
  }
  if (isSection(pathname, "/schedule")) {
    return ["schedule"];
  }
  return ["projects"];
}

export function MainScreenLayout({
  children,
  actions,
}: {
  children: ReactNode;
  actions?: ReactNode;
}) {
  const pathname = usePathname();
  const selectedKeys = resolveSelectedKeys(pathname);

  return (
    <Layout className="main-screen" data-testid="main-screen">
      <Header className="main-screen__top" data-testid="main-screen-top">
        <h1 className="main-screen__brand">
          <Link href="/" className="main-screen__brand-link">
            {/* SVG не проходит через Image Optimization API. */}
            <Image
              src="/brand/logo_full.svg"
              alt="TeachLoom"
              width={LOGO_WIDTH}
              height={LOGO_HEIGHT}
              unoptimized
              preload
            />
          </Link>
        </h1>
        <nav className="main-screen__nav" aria-label="Главное меню">
          {/* disabledOverflow: пункты не сворачиваются в «…» при узкой ширине и в jsdom. */}
          <Menu
            mode="horizontal"
            selectedKeys={selectedKeys}
            items={NAV_ITEMS}
            disabledOverflow
          />
        </nav>
        <div
          className="main-screen__actions-slot"
          data-testid="main-screen-actions-slot"
          aria-hidden={actions ? undefined : "true"}
        >
          {actions}
        </div>
      </Header>

      <Content
        className="main-screen__table-zone"
        data-testid="main-screen-table-zone"
        aria-label="Рабочая область"
      >
        {children}
      </Content>
    </Layout>
  );
}
