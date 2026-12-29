"use client";

import { CopyOutlined } from "@ant-design/icons";
import { Alert, App, Button, Card, Flex, Spin, Typography } from "antd";
import { formatDateTime } from "@/lib/date";
import { IconButton } from "@/ui/IconButton";
import { useIntegrationToken } from "../hooks/useIntegrationToken";

export function McpSettings() {
  const { status, baseUrl, token, error, saving, change, retry, hide } = useIntegrationToken();
  const { message, modal } = App.useApp();

  function confirm(action: "issue" | "revoke") {
    const label = action === "issue" ? "Перевыпустить" : "Отозвать";
    modal.confirm({
      title: `${label} токен MCP?`,
      content: "Старая ссылка и токен перестанут работать сразу после подтверждения.",
      okText: label,
      okButtonProps: { danger: action === "revoke" },
      cancelText: "Отмена",
      onOk: () => change(action),
    });
  }

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      void message.success("Скопировано");
    } catch {
      void message.error("Не удалось скопировать. Выделите текст и скопируйте его вручную.");
    }
  }

  const link = token ? `${baseUrl}/t/${token}/mcp` : null;
  return (
    <Card title={<Typography.Title level={4} style={{ margin: 0 }}>Интеграция MCP</Typography.Title>}>
      <Flex vertical gap="small">
        {error && (
          <Alert type="error" showIcon title={error} action={<Button onClick={retry}>Повторить</Button>} />
        )}
        {!status && !error && <Spin />}
        {status && (
          <>
            {status.configured ? (
              <>
                <Typography.Text>Токен выпущен {formatDateTime(status.issued_at)}</Typography.Text>
                <Flex gap="small" wrap>
                  <Button disabled={saving} onClick={() => confirm("issue")}>Перевыпустить</Button>
                  <Button danger disabled={saving} onClick={() => confirm("revoke")}>Отозвать</Button>
                </Flex>
              </>
            ) : (
              <div><Button type="primary" loading={saving} onClick={() => void change("issue")}>Создать токен</Button></div>
            )}
            {link && (
              <>
                <Alert
                  showIcon
                  type="warning"
                  title="Сохраните ссылку. Она показывается один раз."
                  description="Ссылка даёт доступ к чтению и изменению данных TeachLoom."
                />
                <Flex align="center" gap="small">
                  <Typography.Text code style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                    {link}
                  </Typography.Text>
                  <IconButton
                    tooltip="Скопировать ссылку"
                    icon={<CopyOutlined />}
                    style={{ flexShrink: 0 }}
                    onClick={() => void copy(link)}
                  />
                </Flex>
                <div><Button onClick={hide}>Скрыть ссылку</Button></div>
              </>
            )}
          </>
        )}
      </Flex>
    </Card>
  );
}
