"use client";

import { LogoutOutlined } from "@ant-design/icons";
import { Alert, Button, Spin } from "antd";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { IconButton } from "@/ui";
import { useAuth } from "../hooks/useAuth";
import "./auth-gate.css";

const LOGIN_PATH = "/login";

function LogoutButton() {
  const { logout } = useAuth();
  const [pending, setPending] = useState(false);

  const handleClick = async () => {
    setPending(true);
    try {
      await logout();
    } finally {
      setPending(false);
    }
  };

  return (
    <IconButton
      icon={<LogoutOutlined />}
      tooltip="Выйти"
      loading={pending}
      data-testid="auth-logout-button"
      onClick={() => void handleClick()}
    />
  );
}

export function AuthGate({
  Layout,
  children,
}: {
  Layout: ComponentType<{ actions?: ReactNode; children: ReactNode }>;
  children: ReactNode;
}) {
  const { phase, enabled, error, retry } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const isLoginRoute = pathname === LOGIN_PATH;

  useEffect(() => {
    if (phase === "unauthenticated" && !isLoginRoute) {
      router.replace(LOGIN_PATH);
    } else if (phase === "authenticated" && isLoginRoute) {
      router.replace("/");
    }
  }, [phase, isLoginRoute, router]);

  if (phase === "loading") {
    return (
      <div className="auth-gate" data-testid="auth-gate-loading">
        <Spin size="large" />
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div className="auth-gate" data-testid="auth-gate-error">
        <Alert
          className="auth-gate__alert"
          type="error"
          showIcon
          title={error ?? "Не удалось проверить статус авторизации"}
          action={
            <Button type="primary" size="small" onClick={retry}>
              Повторить
            </Button>
          }
        />
      </div>
    );
  }

  if (phase === "unauthenticated") {
    if (!isLoginRoute) {
      return null;
    }
    return <>{children}</>;
  }

  if (isLoginRoute) {
    return null;
  }

  return (
    <Layout actions={enabled ? <LogoutButton /> : undefined}>{children}</Layout>
  );
}
