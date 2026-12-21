import { defineConfig, devices } from "@playwright/test";

/**
 * E2E против живого UI compose (:3400) + API (:8400).
 * Не поднимает Next через webServer — предусловие: контейнер и backend уже up.
 */
export default defineConfig({
  testDir: "./e2e",
  // Vitest-тесты e2e/support/*.test.ts не должны попадать в Playwright.
  testMatch: "**/*.spec.ts",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: "list",
  timeout: 60_000,
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3400",
    // Trace, видео и скриншоты содержат заголовки, тела запросов и значения полей
    // (пароль, cookie) и не маскируются средствами Playwright.
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
