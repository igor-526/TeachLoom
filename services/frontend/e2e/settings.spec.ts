import type { APIRequestContext, Page, Route } from "@playwright/test";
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
  await expect(page.getByText(token)).toHaveCount(0);
  expect(page.url()).not.toContain(token);
  const storage = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  expect(storage).not.toContain(token);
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
  await expect(card.getByText(MCP_BASE_URL + "/t/<token>/mcp")).toBeVisible();
  await expect(card.getByText(MCP_BASE_URL + "/mcp", { exact: true })).toBeVisible();
  await expect(card.getByText("Authorization: Bearer <token>")).toBeVisible();

  await card.getByRole("button", { name: "Создать токен" }).click();
  const link = MCP_BASE_URL + "/t/" + TOKENS[0] + "/mcp";
  await expect(card.getByText(link)).toBeVisible();
  await card.getByRole("button", { name: "Скопировать ссылку" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);
  await card.getByRole("button", { name: "Скрыть ссылку и токен" }).click();
  await expectNoSecret(page, TOKENS[0]!);

  await page.reload();
  await expect(card.getByText(/Токен выпущен/)).toBeVisible();
  await expect(card.getByText(MCP_BASE_URL + "/t/••••••/mcp")).toBeVisible();

  for (const label of ["Перевыпустить", "Отозвать"]) {
    await card.getByRole("button", { name: label }).click();
    const dialog = page.getByRole("dialog").filter({ hasText: "перестанут работать сразу" });
    await dialog.getByRole("button", { name: "Отмена" }).click();
    await expect(dialog).toHaveCount(0);
  }
  expect(writes).toEqual(["POST"]);
  await expect(card.getByText(/Токен выпущен/)).toBeVisible();

  await card.getByRole("button", { name: "Перевыпустить" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Перевыпустить" }).click();
  await expect(card.getByText(TOKENS[1]!, { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Расписание" }).first().click();
  await expect(page).not.toHaveURL(/\/settings$/);
  await page.getByRole("link", { name: "Настройки" }).click();
  await expect(card.getByText(/Токен выпущен/)).toBeVisible();
  await expectNoSecret(page, TOKENS[1]!);

  await card.getByRole("button", { name: "Отозвать" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Отозвать" }).click();
  await expect(card.getByRole("button", { name: "Создать токен" })).toBeVisible();
  expect(writes).toEqual(["POST", "POST", "DELETE"]);
  expect(errors).toEqual([]);
});
