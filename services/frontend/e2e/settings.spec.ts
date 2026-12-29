import type { APIRequestContext, Locator, Page, Route } from "@playwright/test";
import { expect, fillSecret, test } from "./support/fixtures";

const API_BASE_URL = (
  process.env.PLAYWRIGHT_API_URL ?? "http://127.0.0.1:8400"
).replace(/\/+$/, "");
const MCP_BASE_URL = (
  process.env.PLAYWRIGHT_MCP_URL ?? "http://127.0.0.1:8411"
).replace(/\/+$/, "");

/** Поддельные токены: сценарий не перевыпускает настоящий токен стенда. */
const TOKENS = ["tl_" + "e".repeat(43), "tl_" + "f".repeat(43)];
const ISSUED_AT = "2026-12-28T07:00:00Z";

type AuthStatus = {
  enabled: boolean;
  authenticated: boolean;
};

async function signIn(page: Page, request: APIRequestContext): Promise<void> {
  const statusResponse = await request.get(API_BASE_URL + "/auth/status");
  expect(statusResponse.status()).toBe(200);
  const status = (await statusResponse.json()) as AuthStatus;
  if (!status.enabled) {
    return;
  }
  const password = process.env.PLAYWRIGHT_TEACHER_PASSWORD;
  expect(password, "Для E2E при включённой защите задайте PLAYWRIGHT_TEACHER_PASSWORD").toBeTruthy();
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await fillSecret(page.getByLabel("Пароль"), password!);
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page).toHaveURL(/\/$/);
}

function corsHeadersFor(route: Route): Record<string, string> {
  const origin = route.request().headers()["origin"] ?? "http://127.0.0.1:3400";
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-credentials": "true",
    "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
    "access-control-allow-headers": "content-type, accept",
    vary: "Origin",
    "cache-control": "no-store",
  };
}

async function expectNoSecret(page: Page, token: string): Promise<void> {
  await expect(page.locator("body")).not.toContainText(token);
  expect(page.url()).not.toContain(token);
  const storage = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  expect(storage).not.toContain(token);
}

async function expectCard(card: Locator, link?: string): Promise<void> {
  await expect(card.getByText(/https?:\/\//)).toHaveCount(link ? 1 : 0);
  await expect(card.getByRole("button", { name: "Скопировать ссылку" })).toHaveCount(link ? 1 : 0);
  await expect(card.getByRole("button", { name: "Скопировать токен" })).toHaveCount(0);
  await expect(card.getByText(/Streamable HTTP|заголовок|Authorization|<token>|••••••/)).toHaveCount(0);
  await expect(card.getByText(/^tl_/)).toHaveCount(0);
}

async function expectEmptyCard(card: Locator): Promise<void> {
  await expect(card.getByRole("button", { name: "Создать токен" })).toBeVisible();
  await expect(card).toHaveText(/^Интеграция MCPСоздать токен$/);
  await expectCard(card);
}

async function expectConfiguredCard(card: Locator): Promise<void> {
  await expect(card.getByText(/Токен выпущен/)).toBeVisible();
  await expect(card.getByRole("button", { name: "Перевыпустить" })).toBeEnabled();
  await expect(card.getByRole("button", { name: "Отозвать" })).toBeEnabled();
  await expectCard(card);
}

async function expectCopy(page: Page, card: Locator, token: string, key: "Enter" | "Space"): Promise<void> {
  const url = MCP_BASE_URL + "/t/" + token + "/mcp";
  const link = card.getByText(url, { exact: true });
  const copy = card.getByRole("button", { name: "Скопировать ссылку" });
  await expect(link).toBeVisible();
  await expect(copy).toBeVisible();
  await expect(copy.locator("svg")).toBeVisible();
  await expect(copy).toHaveText("");
  await expectCard(card, url);
  const linkBox = await link.boundingBox();
  const copyBox = await copy.boundingBox();
  expect(linkBox).not.toBeNull();
  expect(copyBox).not.toBeNull();
  expect(copyBox!.x).toBeGreaterThanOrEqual(linkBox!.x + linkBox!.width);
  expect(copyBox!.y).toBeLessThan(linkBox!.y + linkBox!.height);
  expect(copyBox!.y + copyBox!.height).toBeGreaterThan(linkBox!.y);

  await card.getByRole("button", { name: "Отозвать" }).focus();
  await page.keyboard.press("Tab");
  await expect(copy).toBeFocused();
  await page.keyboard.press(key);
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(url);
}

test("настройки: оба блока, выпуск, копирование, скрытие, перевыпуск и отзыв токена MCP", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  const writes: string[] = [];
  let issued = 0;
  let configured = false;
  await page.route(API_BASE_URL + "/auth/integration-token", async (route) => {
    const method = route.request().method();
    if (method === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeadersFor(route) });
      return;
    }
    let body: unknown = configured
      ? { configured: true, issued_at: ISSUED_AT }
      : { configured: false, issued_at: null };
    if (method === "POST") {
      writes.push(method);
      configured = true;
      body = { token: TOKENS[issued++], issued_at: ISSUED_AT };
    } else if (method === "DELETE") {
      writes.push(method);
      configured = false;
      body = { status: "ok" };
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: corsHeadersFor(route),
      body: JSON.stringify(body),
    });
  });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await signIn(page, request);

  await page.goto("/settings");
  await expect(page.locator(".status-settings")).toBeVisible();
  await expect(page.getByRole("button", { name: "Добавить статус" })).toBeVisible();
  const card = page.locator(".ant-card").filter({ has: page.getByRole("heading", { name: "Интеграция MCP" }) });
  await expectEmptyCard(card);
  await card.getByRole("button", { name: "Создать токен" }).click();
  await expectCopy(page, card, TOKENS[0]!, "Enter");
  await card.getByRole("button", { name: "Скрыть ссылку" }).click();
  await expectNoSecret(page, TOKENS[0]!);
  await expectConfiguredCard(card);

  await page.reload();
  await expectConfiguredCard(card);
  await expectNoSecret(page, TOKENS[0]!);

  for (const label of ["Перевыпустить", "Отозвать"]) {
    await card.getByRole("button", { name: label }).click();
    const dialog = page.getByRole("dialog").filter({ hasText: "перестанут работать сразу" });
    await dialog.getByRole("button", { name: "Отмена" }).click();
    await expect(dialog).toHaveCount(0);
  }
  expect(writes).toEqual(["POST"]);
  await expectConfiguredCard(card);

  await card.getByRole("button", { name: "Перевыпустить" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Перевыпустить" }).click();
  await expectCopy(page, card, TOKENS[1]!, "Space");
  await page.getByRole("link", { name: "Расписание" }).first().click();
  await expect(page).toHaveURL(/\/schedule(?:\?|$)/);
  await expect(card).toHaveCount(0);
  await expectNoSecret(page, TOKENS[1]!);
  await page.getByRole("link", { name: "Настройки" }).click();
  await expectConfiguredCard(card);
  await expectNoSecret(page, TOKENS[1]!);

  await card.getByRole("button", { name: "Отозвать" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Отозвать" }).click();
  await expectEmptyCard(card);
  await expectNoSecret(page, TOKENS[1]!);
  expect(writes).toEqual(["POST", "POST", "DELETE"]);
  expect(errors).toEqual([]);
});
