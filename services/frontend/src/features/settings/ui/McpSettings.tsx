"use client";

import { Alert, App, Button, Card, Flex, Spin, Typography } from "antd";
import { formatDateTime } from "@/lib/date";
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

  const link = `${baseUrl}/t/${token ?? "<token>"}/mcp`;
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
                <Typography.Text code>{baseUrl}/t/••••••/mcp</Typography.Text>
                <Flex gap="small" wrap>
                  <Button disabled={saving} onClick={() => confirm("issue")}>Перевыпустить</Button>
                  <Button danger disabled={saving} onClick={() => confirm("revoke")}>Отозвать</Button>
                </Flex>
              </>
            ) : (
              <div><Button type="primary" loading={saving} onClick={() => void change("issue")}>Создать токен</Button></div>
            )}
            {token && (
              <>
                <Alert
                  showIcon
                  type="warning"
                  title="Сохраните ссылку и токен. Они показываются один раз."
                  description="Ссылка и токен дают доступ к чтению и изменению данных TeachLoom."
                />
                <Typography.Text>Ссылка</Typography.Text>
                <Typography.Text code>{link}</Typography.Text>
                <Typography.Text>Токен</Typography.Text>
                <Typography.Text code>{token}</Typography.Text>
                <Flex gap="small" wrap>
                  <Button onClick={() => void copy(link)}>Скопировать ссылку</Button>
                  <Button onClick={() => void copy(token)}>Скопировать токен</Button>
                  <Button onClick={hide}>Скрыть ссылку и токен</Button>
                </Flex>
              </>
            )}
            <Typography.Paragraph style={{ margin: 0 }}>
              В MCP-клиенте выберите Streamable HTTP. По ссылке дополнительный заголовок не нужен.
            </Typography.Paragraph>
            {!token && <Typography.Text code>{link}</Typography.Text>}
            <Typography.Text>Для подключения через заголовок используйте адрес</Typography.Text>
            <Typography.Text code>{baseUrl}/mcp</Typography.Text>
            <Typography.Text code>Authorization: Bearer {"<token>"}</Typography.Text>
          </>
        )}
      </Flex>
    </Card>
  );
}
