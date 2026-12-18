"use client";

import {
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  ProjectOutlined,
} from "@ant-design/icons";
import { Button, Layout, Menu, Typography, type MenuProps } from "antd";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import "./main-screen-layout.css";

const { Sider, Content } = Layout;

const NAV_ITEMS: MenuProps["items"] = [
  {
    key: "projects",
    icon: <ProjectOutlined />,
    label: <Link href="/">Проекты</Link>,
  },
];

function resolveSelectedKeys(pathname: string | null): string[] {
  if (
    !pathname ||
    pathname === "/" ||
    pathname === "/projects" ||
    pathname.startsWith("/projects/")
  ) {
    return ["projects"];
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
  const [collapsed, setCollapsed] = useState(false);
  const pathname = usePathname();
  const selectedKeys = resolveSelectedKeys(pathname);

  return (
    <div className="main-screen" data-testid="main-screen">
      <header className="main-screen__top" data-testid="main-screen-top">
        <Typography.Title level={2} className="main-screen__title">
          TeachLoom
        </Typography.Title>
        <div
          className="main-screen__actions-slot"
          data-testid="main-screen-actions-slot"
          aria-hidden={actions ? undefined : "true"}
        >
          {actions}
        </div>
      </header>

      <Layout className="main-screen__body">
        <Sider
          collapsible
          collapsed={collapsed}
          trigger={null}
          theme="light"
          width={220}
          collapsedWidth={64}
          className="main-screen__sider"
          data-testid="main-screen-sider"
        >
          <div className="main-screen__sider-inner">
            <nav className="main-screen__nav" aria-label="Главное меню">
              <Menu
                mode="inline"
                selectedKeys={selectedKeys}
                items={NAV_ITEMS}
                className="main-screen__menu"
              />
            </nav>
            <div className="main-screen__sider-footer">
              <Button
                type="text"
                block
                className="main-screen__sider-toggle"
                data-testid="main-screen-sider-toggle"
                icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                aria-label={collapsed ? "Развернуть меню" : "Свернуть меню"}
                aria-expanded={!collapsed}
                onClick={() => setCollapsed((prev) => !prev)}
              />
            </div>
          </div>
        </Sider>

        <Content
          className="main-screen__table-zone"
          data-testid="main-screen-table-zone"
          aria-label="Рабочая область"
        >
          {children}
        </Content>
      </Layout>
    </div>
  );
}
