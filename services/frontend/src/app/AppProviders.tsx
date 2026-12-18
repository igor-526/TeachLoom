"use client";

import { App } from "antd";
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
    <App>
      <NotificationBridge />
      {children}
    </App>
  );
}
