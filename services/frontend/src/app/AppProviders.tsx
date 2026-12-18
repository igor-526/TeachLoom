"use client";

import { App, ConfigProvider } from "antd";
import ruRU from "antd/locale/ru_RU";
import { useEffect, type ReactNode } from "react";
import { setApiNotifier } from "@/lib/notifications";

function NotificationBridge() {
  const { notification } = App.useApp();

  useEffect(() => {
    setApiNotifier({
      error: (detail) => {
        notification.error({ message: detail });
      },
      warning: (detail) => {
        notification.warning({ message: detail });
      },
    });
    return () => {
      setApiNotifier(null);
    };
  }, [notification]);

  return null;
}

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ConfigProvider locale={ruRU}>
      <App>
        <NotificationBridge />
        {children}
      </App>
    </ConfigProvider>
  );
}
