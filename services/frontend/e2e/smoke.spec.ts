import type { Locator, Page, Route } from "@playwright/test";
import { expect, fillSecret, test } from "./support/fixtures";

const API_BASE_URL = (
  process.env.PLAYWRIGHT_API_URL ?? "http://127.0.0.1:8400"
).replace(/\/+$/, "");

type AuthStatus = {
  enabled: boolean;
  authenticated: boolean;
};

type ProjectCard = {
  project_name: string;
  presentation_url: string;
  language: "" | "EN" | "CN";
  name: string;
  description: string;
  created_at: string;
  updated_at: string;
};

type ProjectDetail = ProjectCard & {
  changes: Array<{ dt: string; description: string }>;
};

const MOCK_PROJECTS: ProjectCard[] = [
  {
    project_name: "demo_project",
    presentation_url: "http://127.0.0.1:8480/demo_project/",
    language: "",
    name: "Демо проект",
    description: "Описание для E2E-проверки авторизации",
    created_at: "2026-12-01T10:00:00Z",
    updated_at: "2026-12-02T12:00:00Z",
  },
];

function corsHeadersFor(route: Route): Record<string, string> {
  const origin = route.request().headers()["origin"] ?? "http://127.0.0.1:3400";
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-credentials": "true",
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type, accept",
    vary: "Origin",
    "cache-control": "no-store",
  };
}

async function fulfillJson(
  route: Route,
  status: number,
  body: unknown,
): Promise<void> {
  await route.fulfill({
    status,
    contentType: "application/json",
    headers: corsHeadersFor(route),
    body: JSON.stringify(body),
  });
}

async function expectAppIcon(page: Page): Promise<void> {
  const iconLink = page.locator('head link[rel="icon"]');
  await expect(iconLink).toHaveCount(1);
  const href = await iconLink.getAttribute("href");
  expect(href).toMatch(/^\/icon\.svg(\?|$)/);
  await expect(page.locator('head link[href*="favicon.ico"]')).toHaveCount(0);

  const iconResponse = await page.request.get(href!);
  expect(iconResponse.status()).toBe(200);
  expect(iconResponse.headers()["content-type"]).toContain("image/svg+xml");
}

/**
 * Строка проекта в таблице «Проекты». Ключ обязан совпадать с `rowKey` строк проектов
 * в `ProjectsScreen` (`project:<project_name>`); строки папок имеют префикс `folder:`.
 */
function projectRow(page: Page, projectName: string): Locator {
  return page.locator(
    `.ant-table-tbody tr.projects-row--project[data-row-key="project:${projectName}"]`,
  );
}

/** «Выйти» — последний элемент верхнего меню: правее пункта «Проекты» и у правого края шапки. */
async function expectLogoutAtRightEnd(page: Page): Promise<void> {
  const top = page.getByTestId("main-screen-top");
  const projectsLink = top
    .getByRole("navigation", { name: "Главное меню" })
    .getByRole("link", { name: "Проекты" });
  const logoutButton = top.getByRole("button", { name: "Выйти" });
  await expect(logoutButton).toBeVisible();

  const topBox = await top.boundingBox();
  const projectsBox = await projectsLink.boundingBox();
  const logoutBox = await logoutButton.boundingBox();
  expect(topBox).not.toBeNull();
  expect(projectsBox).not.toBeNull();
  expect(logoutBox).not.toBeNull();
  expect(logoutBox!.x).toBeGreaterThan(projectsBox!.x + projectsBox!.width);
  // Допуск — горизонтальный padding шапки (24px) с запасом на рамку кнопки.
  expect(topBox!.x + topBox!.width - (logoutBox!.x + logoutBox!.width)).toBeLessThanOrEqual(32);
}

test("главная страница TeachLoom: меню, таблица проектов, скролл и Drawer без ошибок", async ({
  page,
  request,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));

  const statusResponse = await request.get(`${API_BASE_URL}/auth/status`);
  expect(statusResponse.status()).toBe(200);
  const authStatus = (await statusResponse.json()) as AuthStatus;

  const teacherPassword = process.env.PLAYWRIGHT_TEACHER_PASSWORD;
  if (authStatus.enabled && !authStatus.authenticated) {
    expect(
      teacherPassword,
      "Для E2E при включённой защите задайте PLAYWRIGHT_TEACHER_PASSWORD",
    ).toBeTruthy();
    const loginResponse = await request.post(`${API_BASE_URL}/auth/login`, {
      data: { password: teacherPassword },
    });
    expect(loginResponse.status()).toBe(200);
  }

  const listResponse = await request.get(`${API_BASE_URL}/projects`);
  expect(listResponse.status()).toBe(200);
  const projects = (await listResponse.json()) as ProjectCard[];

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");

  if (authStatus.enabled) {
    await expect(page).toHaveURL(/\/login$/);
    await expectAppIcon(page);
    await fillSecret(page.getByLabel("Пароль"), teacherPassword!);
    await page.getByRole("button", { name: "Войти" }).click();
    await expect(page).toHaveURL(/\/$/);
  }

  await expect(page).toHaveTitle("TeachLoom");
  await expect(page.getByRole("heading", { name: "TeachLoom" })).toBeVisible();

  if (authStatus.enabled) {
    await expect(page.getByRole("button", { name: "Выйти" })).toBeVisible();
  } else {
    await expect(page.getByRole("button", { name: "Выйти" })).toHaveCount(0);
  }

  // Верхнее меню: логотип → «Главное меню» → слот действий справа, без бокового меню
  const top = page.getByTestId("main-screen-top");
  const logo = top
    .getByRole("heading", { name: "TeachLoom" })
    .getByRole("img", { name: "TeachLoom" });
  await expect(logo).toBeVisible();
  await expect
    .poll(() => logo.evaluate((img: HTMLImageElement) => (img.complete ? img.naturalWidth : 0)))
    .toBeGreaterThan(0);
  const logoResponse = await page.request.get("/brand/logo_full.svg");
  expect(logoResponse.status()).toBe(200);
  expect(logoResponse.headers()["content-type"]).toContain("image/svg+xml");

  const nav = top.getByRole("navigation", { name: "Главное меню" });
  await expect(nav).toBeVisible();
  await expect(nav.locator(".ant-menu")).toHaveClass(/ant-menu-horizontal/);
  const projectsNavItem = nav
    .getByRole("link", { name: "Проекты" })
    .locator("xpath=ancestor::li[contains(@class,'ant-menu-item')]");
  await expect(projectsNavItem).toHaveClass(/ant-menu-item-selected/);

  const logoBox = await logo.boundingBox();
  const navItemBox = await projectsNavItem.boundingBox();
  expect(logoBox).not.toBeNull();
  expect(navItemBox).not.toBeNull();
  expect(navItemBox!.x).toBeGreaterThanOrEqual(logoBox!.x + logoBox!.width);

  await expect(page.getByTestId("main-screen-sider")).toHaveCount(0);
  await expect(page.getByTestId("main-screen-sider-toggle")).toHaveCount(0);
  await expect(page.locator(".ant-layout-sider")).toHaveCount(0);

  if (authStatus.enabled) {
    await expectLogoutAtRightEnd(page);
  }

  await expectAppIcon(page);

  // 4 колонки с контролами сортировки/фильтров и без пагинации
  const headers = page.locator(".ant-table-thead th");
  await expect(headers).toHaveText([
    "Язык",
    "Наименование",
    "Описание",
    "Действия",
  ]);
  await expect(page.getByRole("button", { name: /Сбросить/ })).toBeDisabled();
  await expect(page.locator(".ant-table-column-sorters")).toHaveCount(0);
  await expect(page.locator(".ant-table-filter-trigger")).toHaveCount(0);
  await expect(page.locator(".ant-pagination")).toHaveCount(0);

  if (projects.length > 0) {
    const first = projects[0]!;
    const firstRow = projectRow(page, first.project_name);
    await expect(firstRow).toBeVisible();

    // Проверка отсутствия вертикального скролла документа
    const docScroll = await page.evaluate(() => ({
      scrollHeight: document.documentElement.scrollHeight,
      clientHeight: document.documentElement.clientHeight,
    }));
    expect(docScroll.scrollHeight).toBeLessThanOrEqual(docScroll.clientHeight);

    // Проверка прокрутки только тела таблицы при компактной высоте окна
    await page.setViewportSize({ width: 1280, height: 360 });
    const tableBody = page.locator(".ant-table-body");
    await expect(tableBody).toBeVisible();
    const scrollInfo = await tableBody.evaluate((el) => {
      const header = document.querySelector(".ant-table-header");
      const toolbar = document.querySelector(".table-view__toolbar");
      const top = document.querySelector(".main-screen__top");
      const headerTopBefore = header?.getBoundingClientRect().top ?? -1;
      const toolbarTopBefore = toolbar?.getBoundingClientRect().top ?? -1;
      const topBefore = top?.getBoundingClientRect().top ?? -1;
      const before = el.scrollTop;
      el.scrollTop = 120;
      return {
        before,
        after: el.scrollTop,
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
        headerTopBefore,
        headerTopAfter: header?.getBoundingClientRect().top ?? -1,
        toolbarTopBefore,
        toolbarTopAfter: toolbar?.getBoundingClientRect().top ?? -1,
        topBefore,
        topAfter: top?.getBoundingClientRect().top ?? -1,
        docScrollHeight: document.documentElement.scrollHeight,
        docClientHeight: document.documentElement.clientHeight,
      };
    });
    expect(scrollInfo.docScrollHeight).toBeLessThanOrEqual(
      scrollInfo.docClientHeight,
    );
    expect(scrollInfo.clientHeight).toBeLessThan(360);
    expect(scrollInfo.scrollHeight).toBeGreaterThan(scrollInfo.clientHeight);
    expect(scrollInfo.after).toBeGreaterThan(scrollInfo.before);
    expect(scrollInfo.headerTopAfter).toBe(scrollInfo.headerTopBefore);
    expect(scrollInfo.toolbarTopAfter).toBe(scrollInfo.toolbarTopBefore);
    expect(scrollInfo.topAfter).toBe(scrollInfo.topBefore);

    // Возврат к стандартному viewport и сброс скролла
    await page.setViewportSize({ width: 1280, height: 800 });
    await tableBody.evaluate((el) => {
      el.scrollTop = 0;
    });

    // Ссылка «Наименование» содержит чистый presentation_url без токена
    const titleLink = firstRow.getByRole("link");
    await expect(titleLink).toHaveAttribute("href", first.presentation_url);
    await expect(titleLink).toHaveAttribute("target", "_blank");

    // Кнопка «Доступы» открывает Drawer доступов: отзыв вместо удаления и окно «Статистика»
    const accessesResponse = await request.get(
      `${API_BASE_URL}/projects/${encodeURIComponent(first.project_name)}/accesses`,
    );
    expect(accessesResponse.status()).toBe(200);
    const accesses = (await accessesResponse.json()) as unknown[];

    await firstRow.getByRole("button", { name: "Доступы" }).click();
    const accessesDialog = page.getByRole("dialog");
    await expect(accessesDialog).toBeVisible();
    await expect(accessesDialog.getByText(/Удалить/)).toHaveCount(0);
    if (accesses.length > 0) {
      await expect(
        accessesDialog.getByRole("button", { name: "Отозвать доступ" }),
      ).toHaveCount(accesses.length);
    }

    await accessesDialog.getByRole("button", { name: /Статистика/ }).click();
    const statisticsDialog = page
      .getByRole("dialog")
      .filter({ hasText: `Статистика: ${first.name}` });
    await expect(statisticsDialog).toBeVisible();
    await expect(
      statisticsDialog
        .getByTestId("access-sessions-chart")
        .or(statisticsDialog.getByText("За выбранный период посещений нет")),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(statisticsDialog).toHaveCount(0);

    await accessesDialog.getByRole("button", { name: "Закрыть" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // Кнопка «Поделиться» открывает модальное окно и закрывается
    await firstRow.getByRole("button", { name: "Поделиться" }).click();
    const shareDialog = page.getByRole("dialog");
    await expect(shareDialog).toBeVisible();
    await shareDialog.getByRole("button", { name: "Отмена" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // Клик по ячейке описания открывает Drawer справа шириной 50%
    const detailResponse = await request.get(
      `${API_BASE_URL}/projects/${encodeURIComponent(first.project_name)}`,
    );
    expect(detailResponse.status()).toBe(200);
    const detail = (await detailResponse.json()) as ProjectDetail;

    await firstRow.locator("td").nth(2).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    const drawerWrapper = page.locator(".ant-drawer-content-wrapper").first();
    const wrapperBox = await drawerWrapper.boundingBox();
    expect(wrapperBox).not.toBeNull();
    expect(Math.abs(wrapperBox!.width - 1280 * 0.5)).toBeLessThanOrEqual(4);
    expect(wrapperBox!.x).toBeGreaterThanOrEqual(1280 * 0.5 - 4);

    await expect(dialog.getByText(detail.project_name, { exact: true })).toBeVisible();
    await expect(dialog.getByText("Язык", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Создан", { exact: true })).toBeVisible();
    await expect(dialog.getByText("Обновлён", { exact: true })).toBeVisible();
    if (detail.changes.length === 0) {
      await expect(dialog.getByText("История изменений пуста")).toBeVisible();
    } else {
      await expect(
        dialog.getByText(detail.changes[0]!.description),
      ).toBeVisible();
    }

    await dialog.getByRole("button", { name: "Закрыть" }).click();
    await expect(dialog).toBeHidden();
  }

  expect(errors).toEqual([]);
});

test("отключённая защита: прямой вход на / без кнопки выхода и редирект /login → /", async ({
  page,
  request,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));

  const statusResponse = await request.get(`${API_BASE_URL}/auth/status`);
  expect(statusResponse.status()).toBe(200);
  const authStatus = (await statusResponse.json()) as AuthStatus;

  if (authStatus.enabled) {
    await page.route(`${API_BASE_URL}/**`, async (route) => {
      if (route.request().method() === "OPTIONS") {
        await route.fulfill({ status: 204, headers: corsHeadersFor(route) });
        return;
      }
      const pathname = new URL(route.request().url()).pathname;
      if (pathname === "/auth/status") {
        await fulfillJson(route, 200, { enabled: false, authenticated: true });
        return;
      }
      if (pathname === "/projects") {
        await fulfillJson(route, 200, MOCK_PROJECTS);
        return;
      }
      await route.continue();
    });
  }

  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "TeachLoom" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Выйти" })).toHaveCount(0);

  await page.goto("/login");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "TeachLoom" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Выйти" })).toHaveCount(0);

  expect(errors).toEqual([]);
});

test("включённая защита: редирект / → /login, ошибка пароля, вход, проекты и выход", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));

  let authenticated = false;
  let projectsRequestedWhileUnauthenticated = false;
  const expectedPassword = "e2e-teacher-password";

  await page.route(`${API_BASE_URL}/**`, async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeadersFor(route) });
      return;
    }

    const pathname = new URL(req.url()).pathname;

    if (pathname === "/auth/status" && req.method() === "GET") {
      await fulfillJson(route, 200, { enabled: true, authenticated });
      return;
    }

    if (pathname === "/auth/refresh" && req.method() === "POST") {
      if (authenticated) {
        await fulfillJson(route, 200, { status: "ok" });
      } else {
        await fulfillJson(route, 401, { detail: "Требуется авторизация" });
      }
      return;
    }

    if (pathname === "/auth/login" && req.method() === "POST") {
      const payload = req.postDataJSON() as { password?: string } | null;
      if (payload?.password === expectedPassword) {
        authenticated = true;
        await fulfillJson(route, 200, { status: "ok" });
      } else {
        await fulfillJson(route, 401, { detail: "Неверный пароль" });
      }
      return;
    }

    if (pathname === "/auth/logout" && req.method() === "POST") {
      authenticated = false;
      await fulfillJson(route, 200, { status: "ok" });
      return;
    }

    if (pathname === "/projects" && req.method() === "GET") {
      if (!authenticated) {
        projectsRequestedWhileUnauthenticated = true;
        await fulfillJson(route, 401, { detail: "Требуется авторизация" });
        return;
      }
      await fulfillJson(route, 200, MOCK_PROJECTS);
      return;
    }

    await route.continue();
  });

  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByTestId("main-screen")).toHaveCount(0);
  await expectAppIcon(page);
  await expect(page.getByLabel("Пароль")).toBeVisible();
  await expect(page.locator("form input")).toHaveCount(1);
  await expect(page.locator('input[type="password"]')).toHaveCount(1);
  expect(projectsRequestedWhileUnauthenticated).toBe(false);

  await page.getByLabel("Пароль").fill("wrong-password");
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page.getByTestId("login-screen").getByRole("alert")).toContainText("Неверный пароль");
  await expect(page).toHaveURL(/\/login$/);

  await page.getByLabel("Пароль").fill(expectedPassword);
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId("main-screen")).toBeVisible();
  await expect(page.getByText("Демо проект")).toBeVisible();

  await expectLogoutAtRightEnd(page);
  const logoutButton = page.getByRole("button", { name: "Выйти" });
  await logoutButton.click();

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel("Пароль")).toBeVisible();
  await expect(page.getByRole("button", { name: "Выйти" })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("backend /health отвечает 200 ok", async ({ request }) => {
  const response = await request.get(`${API_BASE_URL}/health`);
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
});
