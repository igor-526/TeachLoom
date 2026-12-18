import { expect, test } from "@playwright/test";

const API_BASE_URL = process.env.PLAYWRIGHT_API_URL ?? "http://127.0.0.1:8400";

type ProjectCard = {
  project_name: string;
  name: string;
  description: string;
  created_at: string;
  updated_at: string;
};

type ProjectDetail = ProjectCard & {
  changes: Array<{ dt: string; description: string }>;
};

test("главная страница TeachLoom: меню, таблица проектов, скролл и Drawer без ошибок", async ({
  page,
  request,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));

  const listResponse = await request.get(`${API_BASE_URL}/projects`);
  expect(listResponse.status()).toBe(200);
  const projects = (await listResponse.json()) as ProjectCard[];

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");

  await expect(page).toHaveTitle("TeachLoom");
  await expect(page.getByRole("heading", { name: "TeachLoom" })).toBeVisible();

  // Левое сворачиваемое меню и активный пункт «Проекты»
  const nav = page.getByRole("navigation", { name: "Главное меню" });
  await expect(nav).toBeVisible();
  const projectsNavItem = nav
    .getByRole("link", { name: "Проекты" })
    .locator("xpath=ancestor::li[contains(@class,'ant-menu-item')]");
  await expect(projectsNavItem).toHaveClass(/ant-menu-item-selected/);

  const sider = page.getByTestId("main-screen-sider");
  const toggle = page.getByTestId("main-screen-sider-toggle");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const expandedBox = await sider.boundingBox();
  expect(expandedBox).not.toBeNull();

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toHaveAttribute("aria-label", "Развернуть меню");
  await expect(sider).toHaveClass(/ant-layout-sider-collapsed/);

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(sider).not.toHaveClass(/ant-layout-sider-collapsed/);

  // 3 колонки без сортировок, фильтров и пагинации
  const headers = page.locator(".ant-table-thead th");
  await expect(headers).toHaveText(["Наименование", "Описание", "Действия"]);
  await expect(page.locator(".ant-table-column-sorters")).toHaveCount(0);
  await expect(page.locator(".ant-table-filter-trigger")).toHaveCount(0);
  await expect(page.locator(".ant-pagination")).toHaveCount(0);

  if (projects.length > 0) {
    const first = projects[0]!;
    const firstRow = page.locator(
      `.ant-table-tbody tr[data-row-key="${first.project_name}"]`,
    );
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

    // Клики по ссылке и кнопкам действий не открывают Drawer и не меняют URL
    const initialUrl = page.url();
    await firstRow.getByRole("link").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(page.url()).toBe(initialUrl);

    await firstRow.getByRole("button", { name: "Доступы" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await firstRow.getByRole("button", { name: "Поделиться" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // Клик по ячейке описания открывает Drawer справа шириной 50%
    const detailResponse = await request.get(
      `${API_BASE_URL}/projects/${encodeURIComponent(first.project_name)}`,
    );
    expect(detailResponse.status()).toBe(200);
    const detail = (await detailResponse.json()) as ProjectDetail;

    await firstRow.locator("td").nth(1).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    const drawerWrapper = page.locator(".ant-drawer-content-wrapper").first();
    const wrapperBox = await drawerWrapper.boundingBox();
    expect(wrapperBox).not.toBeNull();
    expect(Math.abs(wrapperBox!.width - 1280 * 0.5)).toBeLessThanOrEqual(4);
    expect(wrapperBox!.x).toBeGreaterThanOrEqual(1280 * 0.5 - 4);

    await expect(dialog.getByText(detail.project_name, { exact: true })).toBeVisible();
    await expect(dialog.getByText(detail.created_at).first()).toBeVisible();
    await expect(dialog.getByText(detail.updated_at).first()).toBeVisible();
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

test("backend /health отвечает 200 ok", async ({ request }) => {
  const response = await request.get(`${API_BASE_URL}/health`);
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
});
