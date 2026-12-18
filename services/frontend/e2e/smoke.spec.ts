import { expect, test } from "@playwright/test";

const API_BASE_URL = process.env.PLAYWRIGHT_API_URL ?? "http://127.0.0.1:8400";

test("главная страница TeachLoom открывается без ошибок", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await page.goto("/");

  await expect(page).toHaveTitle("TeachLoom");
  await expect(page.getByRole("heading", { name: "TeachLoom" })).toBeVisible();
  await expect(page.getByTestId("home-empty")).toBeVisible();
  expect(errors).toEqual([]);
});

test("backend /health отвечает 200 ok", async ({ request }) => {
  const response = await request.get(`${API_BASE_URL}/health`);
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
});
