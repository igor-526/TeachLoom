import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfigProvider } from "antd";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppProviders } from "@/app/AppProviders";
import { settings } from "@/test/calendarStatuses";
import { server } from "@/test/msw";
import { SettingsScreen } from "./SettingsScreen";

const BASE = "http://api.test";
const read = BASE + "/user-settings/calendar-statuses";
const integration = BASE + "/auth/integration-token";
const token = "tl_" + "a".repeat(43);
const nextToken = "tl_" + "b".repeat(43);
const issuedAt = "2026-12-28T07:00:00Z";
const configured = { configured: true, issued_at: issuedAt };
const withoutToken = { configured: false, issued_at: null };

function renderSettings() {
  return render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <AppProviders><SettingsScreen /></AppProviders>
    </ConfigProvider>,
  );
}

function mcpCard() {
  return within(screen.getByRole("heading", { name: "Интеграция MCP" }).closest<HTMLElement>(".ant-card")!);
}

function expectCard(expectedLink?: string) {
  const card = mcpCard();
  expect(card.queryAllByText(/https?:\/\//)).toEqual(
    expectedLink ? [card.getByText(expectedLink, { exact: true })] : [],
  );
  expect(card.queryAllByRole("button", { name: "Скопировать ссылку" })).toHaveLength(
    expectedLink ? 1 : 0,
  );
  expect(card.queryByRole("button", { name: "Скопировать токен" })).toBeNull();
  expect(card.queryByText(/Streamable HTTP|заголовок|Authorization|<token>|••••••/)).toBeNull();
  expect(card.queryByText(/^tl_/)).toBeNull();
}

function expectEmptyCard() {
  expectCard();
  expect(mcpCard().getByRole("heading")).toHaveTextContent(/^Интеграция MCP$/);
  expect(mcpCard().getAllByRole("button")).toEqual([
    mcpCard().getByRole("button", { name: "Создать токен" }),
  ]);
  expect(mcpCard().getByRole("heading").closest(".ant-card")?.textContent).toBe(
    "Интеграция MCPСоздать токен",
  );
}

async function expectCopy(user: ReturnType<typeof userEvent.setup>, value: string) {
  const link = BASE + "/t/" + value + "/mcp";
  expect(await mcpCard().findByText(link, { exact: true })).toBeVisible();
  expectCard(link);
  const copy = mcpCard().getByRole("button", { name: "Скопировать ссылку" });
  copy.focus();
  await user.keyboard("{Enter}");
  expect(await navigator.clipboard.readText()).toBe(link);
}

async function confirmDialog(label: string, accept: boolean) {
  const text = await screen.findByText(/перестанут работать сразу/);
  const dialog = within(text.closest<HTMLElement>('[role="dialog"]')!);
  await userEvent.click(dialog.getByRole("button", { name: accept ? label : "Отмена" }));
  await waitFor(() => expect(screen.queryByText(/перестанут работать сразу/)).toBeNull());
}

describe("Интеграция MCP", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", BASE);
    vi.stubEnv("NEXT_PUBLIC_MCP_BASE_URL", "");
    server.use(http.get(read, () => HttpResponse.json(settings)));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("ошибка статусов не блокирует MCP и повторяет только запрос статусов", async () => {
    const user = userEvent.setup();
    let mcpReads = 0;
    server.use(
      http.get(read, () => HttpResponse.json({ detail: "Сбой" }, { status: 500 }), { once: true }),
      http.get(integration, () => {
        mcpReads += 1;
        return HttpResponse.json(withoutToken);
      }),
    );
    renderSettings();
    expect(await screen.findByRole("button", { name: "Создать токен" })).toBeVisible();
    expectEmptyCard();
    await user.click(await screen.findByRole("button", { name: "Повторить" }));
    expect(await screen.findByText("Статусов пока нет")).toBeVisible();
    expectEmptyCard();
    expect(mcpReads).toBe(1);
  });

  it.each(["MCP", "статусы"])("пока загружается раздел %s, другой раздел доступен", async (pending) => {
    const response = Promise.withResolvers<void>();
    server.use(
      http.get(integration, async () => {
        if (pending === "MCP") await response.promise;
        return HttpResponse.json(withoutToken);
      }),
      http.get(read, async () => {
        if (pending === "статусы") await response.promise;
        return HttpResponse.json(settings);
      }),
    );
    renderSettings();
    try {
      if (pending === "MCP") {
        expect(await screen.findByText("Статусов пока нет")).toBeVisible();
        expect(mcpCard().queryByRole("button")).toBeNull();
        expectCard();
      } else {
        expect(await mcpCard().findByRole("button", { name: "Создать токен" })).toBeVisible();
        expect(screen.queryByText("Статусов пока нет")).toBeNull();
        expectEmptyCard();
      }
    } finally {
      response.resolve();
    }
    expect(await screen.findByText("Статусов пока нет")).toBeVisible();
    expect(await mcpCard().findByRole("button", { name: "Создать токен" })).toBeVisible();
  });

  it("ошибка MCP не блокирует статусы и повторяет только свой запрос", async () => {
    const user = userEvent.setup();
    let reads = 0;
    server.use(
      http.get(integration, () => HttpResponse.json({ detail: "Сбой" }, { status: 500 }), { once: true }),
      http.get(integration, () => HttpResponse.json(configured)),
      http.get(read, () => {
        reads += 1;
        return HttpResponse.json(settings);
      }),
    );
    renderSettings();
    expect(await screen.findByText("Не удалось загрузить состояние подключения MCP.")).toBeVisible();
    expect(await screen.findByText("Статусов пока нет")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Повторить" }));
    expect(await mcpCard().findByText(/Токен выпущен/)).toBeVisible();
    expectCard();
    expect(reads).toBe(1);
  });

  it("выпускает токен, копирует полную ссылку и скрывает секрет", async () => {
    const user = userEvent.setup();
    let posts = 0;
    server.use(
      http.get(integration, () => HttpResponse.json(withoutToken)),
      http.post(integration, () => {
        posts += 1;
        return HttpResponse.json({ token, issued_at: issuedAt });
      }),
    );
    renderSettings();
    const create = await mcpCard().findByRole("button", { name: "Создать токен" });
    expectEmptyCard();
    await user.click(create);
    await expectCopy(user, token);
    expect(mcpCard().getByText(/Она показывается один раз/)).toBeVisible();
    expect(mcpCard().getByText(/даёт доступ к чтению и изменению данных/)).toBeVisible();
    expect(posts).toBe(1);
    expect(window.location.href).not.toContain(token);
    expect(JSON.stringify({ ...window.localStorage })).not.toContain(token);
    expect(JSON.stringify({ ...window.sessionStorage })).not.toContain(token);

    await user.click(mcpCard().getByRole("button", { name: "Скрыть ссылку" }));
    expect(document.body.textContent).not.toContain(token);
    expectCard();
    expect(mcpCard().getByText(/Токен выпущен/)).toBeVisible();
    expect(mcpCard().getByRole("button", { name: "Перевыпустить" })).toBeEnabled();
    expect(mcpCard().getByRole("button", { name: "Отозвать" })).toBeEnabled();
  });

  it("отмена подтверждения не меняет токен, перевыпуск и отзыв идут после согласия", async () => {
    const user = userEvent.setup();
    const methods: string[] = [];
    server.use(
      http.get(integration, () => HttpResponse.json(configured)),
      http.post(integration, () => {
        methods.push("POST");
        return HttpResponse.json({ token: nextToken, issued_at: issuedAt });
      }),
      http.delete(integration, () => {
        methods.push("DELETE");
        return HttpResponse.json({ status: "ok" });
      }),
    );
    renderSettings();
    await user.click(await screen.findByRole("button", { name: "Перевыпустить" }));
    await confirmDialog("Перевыпустить", false);
    await user.click(screen.getByRole("button", { name: "Отозвать" }));
    await confirmDialog("Отозвать", false);
    expect(methods).toEqual([]);
    expectCard();

    await user.click(screen.getByRole("button", { name: "Перевыпустить" }));
    await confirmDialog("Перевыпустить", true);
    await expectCopy(user, nextToken);

    await user.click(screen.getByRole("button", { name: "Отозвать" }));
    await confirmDialog("Отозвать", true);
    expect(await screen.findByRole("button", { name: "Создать токен" })).toBeVisible();
    expect(document.body.textContent).not.toContain(nextToken);
    expectEmptyCard();
    expect(methods).toEqual(["POST", "DELETE"]);
  });

  it("очищает секрет при уходе со страницы и размонтировании", async () => {
    const user = userEvent.setup();
    server.use(
      http.get(integration, () => HttpResponse.json({ configured: false, issued_at: null }), { once: true }),
      http.get(integration, () => HttpResponse.json(configured)),
      http.post(integration, () => HttpResponse.json({ token, issued_at: issuedAt })),
    );
    const view = renderSettings();
    await user.click(await screen.findByRole("button", { name: "Создать токен" }));
    const link = BASE + "/t/" + token + "/mcp";
    expect(await mcpCard().findByText(link)).toBeVisible();
    fireEvent(window, new Event("pagehide"));
    expect(document.body.textContent).not.toContain(token);
    expectCard();
    fireEvent(window, new PageTransitionEvent("pageshow", { persisted: true }));
    expect(await mcpCard().findByText(/Токен выпущен/)).toBeVisible();
    expectCard();

    await user.click(mcpCard().getByRole("button", { name: "Перевыпустить" }));
    await confirmDialog("Перевыпустить", true);
    expect(await mcpCard().findByText(link)).toBeVisible();

    view.unmount();
    renderSettings();
    expect(await screen.findByText(/Токен выпущен/)).toBeVisible();
    expect(document.body.textContent).not.toContain(token);
    expectCard();
  });

  it("при ошибке выпуска не показывает ответ и перечитывает состояние", async () => {
    const user = userEvent.setup();
    let reads = 0;
    server.use(
      http.get(integration, () => {
        reads += 1;
        return HttpResponse.json(reads === 1 ? { configured: false, issued_at: null } : configured);
      }),
      http.post(integration, () => HttpResponse.json({ token: "tl_short-secret", issued_at: issuedAt })),
    );
    renderSettings();
    await user.click(await screen.findByRole("button", { name: "Создать токен" }));
    expect(await screen.findByText(/Не удалось подтвердить изменение токена MCP/)).toBeVisible();
    expect(await screen.findByText(/Токен выпущен/)).toBeVisible();
    expect(document.body.textContent).not.toContain("tl_short-secret");
    expect(reads).toBe(2);
  });
});
