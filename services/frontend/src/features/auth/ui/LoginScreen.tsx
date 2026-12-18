"use client";

import { LockOutlined } from "@ant-design/icons";
import { Alert, Button, Card, Form, Input, Typography } from "antd";
import { useState } from "react";
import { useAuth } from "../hooks/useAuth";
import { resolveAuthErrorMessage } from "../services/auth";
import "./login-screen.css";

type LoginFormValues = {
  password: string;
};

export function LoginScreen() {
  const { login } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleFinish = async (values: LoginFormValues) => {
    setSubmitError(null);
    setSubmitting(true);
    try {
      await login(values.password);
    } catch (err: unknown) {
      setSubmitError(resolveAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="login-screen" data-testid="login-screen">
      <Card className="login-screen__card">
        <div className="login-screen__header">
          <Typography.Title level={3} className="login-screen__title">
            TeachLoom
          </Typography.Title>
          <Typography.Text type="secondary">
            Вход для преподавателя
          </Typography.Text>
        </div>

        <Form<LoginFormValues>
          layout="vertical"
          requiredMark={false}
          onFinish={(values) => void handleFinish(values)}
        >
          <Form.Item<LoginFormValues>
            label="Пароль"
            name="password"
            rules={[{ required: true, message: "Введите пароль" }]}
          >
            <Input.Password
              prefix={<LockOutlined />}
              placeholder="Введите пароль"
              autoComplete="current-password"
              autoFocus
            />
          </Form.Item>

          <Form.Item className="login-screen__submit">
            <Button
              type="primary"
              htmlType="submit"
              block
              loading={submitting}
            >
              Войти
            </Button>
          </Form.Item>
        </Form>

        {submitError ? (
          <Alert
            className="login-screen__error"
            type="error"
            showIcon
            title={submitError}
          />
        ) : null}
      </Card>
    </main>
  );
}
