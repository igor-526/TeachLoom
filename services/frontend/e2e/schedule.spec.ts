import type { APIRequestContext, Locator, Page, Response } from "@playwright/test";
import { expect, fillSecret, test } from "./support/fixtures";

const API_BASE_URL = (
  process.env.PLAYWRIGHT_API_URL ?? "http://127.0.0.1:8400"
).replace(/\/+$/, "");

/** Неделя далеко в будущем: сценарий не пересекается с реальными занятиями. */
const WEEK = "2030-01-07";
const TUESDAY = "2030-01-08";
const WEDNESDAY = "2030-01-09";
const THURSDAY = "2030-01-10";

type AuthStatus = {
  enabled: boolean;
  authenticated: boolean;
};

type IdCard = { id: string };

type TimeBody = { starts_at: string; ends_at: string };

type Point = { x: number; y: number };

type AxisState = {
  firstSlot: string | undefined;
  lastSlot: string | undefined;
  labels: string[];
};

/** Вход API-клиента и страницы при включённой защите (как в smoke). */
async function signIn(page: Page, request: APIRequestContext): Promise<void> {
  const statusResponse = await request.get(`${API_BASE_URL}/auth/status`);
  expect(statusResponse.status()).toBe(200);
  const status = (await statusResponse.json()) as AuthStatus;
  if (!status.enabled) {
    return;
  }
  const password = process.env.PLAYWRIGHT_TEACHER_PASSWORD;
  expect(password, "Для E2E при включённой защите задайте PLAYWRIGHT_TEACHER_PASSWORD").toBeTruthy();
  if (!status.authenticated) {
    const loginResponse = await request.post(`${API_BASE_URL}/auth/login`, {
      data: { password },
    });
    expect(loginResponse.status()).toBe(200);
  }
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await fillSecret(page.getByLabel("Пароль"), password!);
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page).toHaveURL(/\/$/);
}

function calendar(page: Page): Locator {
  return page.getByTestId("schedule-calendar");
}

function dayCell(page: Page, date: string): Locator {
  return calendar(page).locator(`[role="cell"][data-date="${date}"]`);
}

/** Строки оси FullCalendar 7 помечены `data-time`; подписи есть только у целых часов. */
async function readAxis(page: Page): Promise<AxisState> {
  return calendar(page).evaluate((root) => {
    const rows = Array.from(root.querySelectorAll<HTMLElement>("[data-time]"));
    const slots = [...new Set(rows.map((row) => row.dataset.time ?? ""))].sort();
    const labels = [
      ...new Set(
        rows
          .map((row) => row.textContent?.trim() ?? "")
          .filter((text) => /^\d{2}:\d{2}$/.test(text)),
      ),
    ].sort();
    return { firstSlot: slots[0], lastSlot: slots.at(-1), labels };
  });
}

async function slotHeight(page: Page): Promise<number> {
  const first = await calendar(page).locator('[data-time="10:00:00"]').first().boundingBox();
  const second = await calendar(page).locator('[data-time="10:30:00"]').first().boundingBox();
  expect(first).not.toBeNull();
  expect(second).not.toBeNull();
  return second!.y - first!.y;
}

/**
 * Сетка времени прокручивается внутри календаря, а FullCalendar не находит слот под
 * указателем за видимой границей: перед растягиванием вечернего занятия место под ним
 * открывается прокруткой сетки до конца.
 */
async function scrollGridToBottom(page: Page): Promise<void> {
  await calendar(page).evaluate((root) => {
    root.querySelectorAll<HTMLElement>("*").forEach((el) => {
      if (/auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight) {
        el.scrollTop = el.scrollHeight;
      }
    });
  });
}

async function center(locator: Locator): Promise<Point> {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };
}

/** Плавное перетаскивание: FullCalendar начинает DnD только после смещения указателя. */
async function drag(page: Page, from: Point, to: Point): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x, from.y + 8, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 20 });
  await page.mouse.up();
}

/**
 * Ручка изменения окончания занятия: классы FullCalendar 7 хешированы,
 * поэтому берётся нижний элемент события с курсором изменения высоты.
 */
async function endResizeHandle(event: Locator): Promise<Point> {
  await event.hover();
  const point = await event.evaluate((node) => {
    const root = node.closest<HTMLElement>('[role="listitem"]') ?? node.parentElement;
    if (!root) {
      return null;
    }
    const handles = Array.from(root.querySelectorAll<HTMLElement>("*"))
      .filter((el) =>
        ["ns-resize", "s-resize", "row-resize"].includes(getComputedStyle(el).cursor),
      )
      .map((el) => el.getBoundingClientRect())
      .sort((a, b) => a.bottom - b.bottom);
    const rect = handles.at(-1);
    return rect ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } : null;
  });
  expect(point, "у занятия нет ручки изменения окончания").not.toBeNull();
  return point!;
}

function isTimeChange(response: Response): boolean {
  return (
    response.request().method() === "POST" &&
    /\/calendar-events\/[^/]+\/time$/.test(new URL(response.url()).pathname)
  );
}

/** Момент в поясе браузера: сравнение не зависит от пояса процесса Playwright. */
async function localTime(page: Page, date: string, hours: number, minutes: number): Promise<number> {
  return page.evaluate(
    ([day, h, m]) => {
      const [year, month, dayOfMonth] = day.split("-").map(Number);
      return new Date(year, month - 1, dayOfMonth, h, m).getTime();
    },
    [date, hours, minutes] as const,
  );
}

/**
 * `TimePicker` с `needConfirm={false}` фиксирует введённое время при потере фокуса;
 * Enter внутри формы отправил бы её раньше нажатия «Создать».
 */
async function fillTime(dialog: Locator, label: string, value: string): Promise<void> {
  const input = dialog.getByLabel(label);
  await input.click();
  await input.fill(value);
  await input.press("Tab");
  await expect(input).toHaveValue(value);
}

async function documentScroll(page: Page) {
  return page.evaluate(() => {
    const root = document.scrollingElement ?? document.documentElement;
    return {
      vertical: root.scrollHeight > root.clientHeight,
      horizontal: root.scrollWidth > root.clientWidth,
    };
  });
}

/**
 * Сущности сценария удаляет `afterEach`: при тайм-ауте теста `finally` выполняется
 * уже после закрытия контекста запросов и данные бы остались.
 */
const created: { workspaceId: string | null; studentId: string | null } = {
  workspaceId: null,
  studentId: null,
};

test.afterEach(async ({ request }) => {
  const { workspaceId, studentId } = created;
  created.workspaceId = null;
  created.studentId = null;
  if (workspaceId) {
    await request.delete(`${API_BASE_URL}/calendar-workspaces/${workspaceId}`);
  }
  if (studentId) {
    await request.delete(`${API_BASE_URL}/students/${studentId}`);
  }
});

test("расписание: воркспейс, создание через «+», перенос, растягивание, удаление по ПКМ, ось времени", async ({
  page,
  request,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  const deleteRequests: string[] = [];
  page.on("request", (req) => {
    if (req.method() === "DELETE") {
      deleteRequests.push(new URL(req.url()).pathname);
    }
  });

  await signIn(page, request);

  const stamp = Date.now();
  const workspaceName = `E2E расписание ${stamp}`;
  const student = {
    last_name: `E2E${stamp}`,
    first_name: "Расписание",
    middle_name: "Тестович",
    comment: "",
    group_ids: [],
  };
  const studentLabel = `${student.last_name} ${student.first_name} Т.`;

  const studentResponse = await request.post(`${API_BASE_URL}/students`, { data: student });
  expect(studentResponse.status()).toBe(200);
  const studentId = ((await studentResponse.json()) as IdCard).id;
  created.studentId = studentId;

  const workspaceResponse = await request.post(`${API_BASE_URL}/calendar-workspaces`, {
    data: { name: workspaceName },
  });
  expect(workspaceResponse.status()).toBe(200);
  const workspaceId = ((await workspaceResponse.json()) as IdCard).id;
  created.workspaceId = workspaceId;

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/schedule?week=${WEEK}&workspace=${workspaceId}`);
  await expect(
    page.getByRole("navigation", { name: "Главное меню" }).locator(".ant-menu-item-selected"),
  ).toHaveText(["Расписание"]);
  await expect(page.locator(".schedule-workspace-select")).toContainText(workspaceName);
  const headers = calendar(page).getByRole("columnheader");
  await expect(headers).toHaveCount(7);
  await expect(headers.first()).toContainText("Пн 07.01");
  await expect(headers.last()).toContainText("Вс 13.01");

  // Пустая неделя: ось 09:00–18:00.
  let axis = await readAxis(page);
  expect(axis.labels[0]).toBe("09:00");
  expect(axis.labels.at(-1)! < "18:00").toBe(true);
  expect(axis.firstSlot).toBe("09:00:00");
  expect(axis.lastSlot).toBe("17:30:00");

  const dialog = page.getByRole("dialog", { name: "Новое занятие" });
  for (let index = 0; index < 7; index++) {
    const header = headers.nth(index);
    const add = header.getByRole("button", { name: "Добавить занятие" });
    const cell = await header.boundingBox();
    const title = await header.locator(".schedule-day-header__title").boundingBox();
    const button = await add.boundingBox();
    if (!cell || !title || !button) throw new Error(`Нет заголовка дня ${index}`);
    expect(Math.abs(title.y + title.height / 2 - button.y - button.height / 2)).toBeLessThan(2);
    expect(button.x).toBeGreaterThanOrEqual(title.x + title.width);
    const gap = cell.x + cell.width - button.x - button.width;
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThanOrEqual(10);
    await add.click();
    await expect(dialog.getByLabel("Дата")).toHaveValue(`${String(index + 7).padStart(2, "0")}.01.2030`);
    await dialog.getByRole("button", { name: "Отмена" }).click();
    await expect(dialog).toBeHidden();
  }
  expect(await documentScroll(page)).toEqual({ vertical: false, horizontal: false });

  await calendar(page)
    .locator(`[role="columnheader"][data-date="${TUESDAY}"]`)
    .getByRole("button", { name: "Добавить занятие" })
    .click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Дата")).toHaveValue("08.01.2030");
  await dialog.getByRole("combobox", { name: "Ученик или группа" }).click();
  await page.keyboard.type(student.last_name);
  await page.locator(`.ant-select-item-option[title="У: ${studentLabel.slice(0, -1)}"]`).click();
  await fillTime(dialog, "Начало", "19:00");
  await expect(dialog.getByLabel("Окончание")).toHaveValue("20:00");
  await fillTime(dialog, "Окончание", "20:15");
  const createResponse = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === `/calendar-workspaces/${workspaceId}/events`,
  );
  await dialog.getByRole("button", { name: "Создать" }).click();
  const response = await createResponse;
  expect(response.status()).toBe(200);
  const eventId = ((await response.json()) as IdCard).id;
  await expect(dialog).toBeHidden();

  const event = calendar(page).locator(".schedule-event").filter({ hasText: studentLabel });
  await expect(dayCell(page, TUESDAY).locator(".schedule-event")).toHaveCount(1);
  await expect(event).toContainText("19:00–20:15");

  // Занятие 19:00–20:15 расширяет ось до 21:00.
  axis = await readAxis(page);
  expect(axis.labels[0]).toBe("09:00");
  expect(axis.labels.at(-1)).toBe("20:00");
  expect(axis.lastSlot).toBe("20:30:00");

  // Перенос перетаскиванием со вторника на четверг в то же время.
  await expect(page.locator(".ant-drawer-mask")).toBeHidden();
  await scrollGridToBottom(page);
  const from = await center(event);
  const thursday = await center(dayCell(page, THURSDAY));
  const moveResponse = page.waitForResponse(isTimeChange);
  await drag(page, from, { x: thursday.x, y: from.y });
  const moved = await moveResponse;
  expect(moved.status()).toBe(200);
  const movedBody = moved.request().postDataJSON() as TimeBody;
  expect(new Date(movedBody.starts_at).getTime()).toBe(await localTime(page, THURSDAY, 19, 0));
  expect(new Date(movedBody.ends_at).getTime()).toBe(await localTime(page, THURSDAY, 20, 15));
  await expect(dayCell(page, THURSDAY).locator(".schedule-event")).toHaveCount(1);
  await expect(dayCell(page, TUESDAY).locator(".schedule-event")).toHaveCount(0);

  // Растягивание нижней границы примерно на один слот (30 минут) вниз.
  await scrollGridToBottom(page);
  const handle = await endResizeHandle(event);
  const resizeResponse = page.waitForResponse(isTimeChange);
  await drag(page, handle, { x: handle.x, y: handle.y + (await slotHeight(page)) });
  const resized = await resizeResponse;
  expect(resized.status()).toBe(200);
  const resizedBody = resized.request().postDataJSON() as TimeBody;
  const resizedEnd = new Date(resizedBody.ends_at).getTime();
  expect(new Date(resizedBody.starts_at).getTime()).toBe(await localTime(page, THURSDAY, 19, 0));
  expect(resizedEnd).toBeGreaterThan(await localTime(page, THURSDAY, 20, 15));
  expect(resizedEnd).toBeLessThanOrEqual(await localTime(page, THURSDAY, 21, 0));
  await expect(event).not.toContainText("19:00–20:15");

  // Удаление по ПКМ: отмена без запроса, затем подтверждение.
  await event.click({ button: "right" });
  const confirm = page.getByRole("dialog", { name: "Удалить занятие?" });
  const remove = page.getByRole("menuitem", { name: "Удалить занятие" });
  const contextMenu = page.getByRole("menu").filter({ has: remove });
  await expect(contextMenu.getByRole("menuitem", {name: "Без статуса"})).toBeDisabled();
  await expect(remove).toBeVisible();
  await expect(remove).toBeInViewport({ ratio: 1 });
  await expect(confirm).toBeHidden();
  await headers.first().locator(".schedule-day-header__title").click();
  await expect(remove).toBeHidden();
  await expect(confirm).toBeHidden();
  await expect(event).toBeVisible();
  expect(deleteRequests).toEqual([]);
  await event.click({ button: "right" });
  await remove.click();
  await expect(remove).toBeHidden();
  await confirm.getByRole("button", { name: "Отмена" }).click();
  await expect(confirm).toBeHidden();
  expect(deleteRequests).toEqual([]);

  await event.click({ button: "right" });
  await remove.click();
  const deleteEventResponse = page.waitForResponse(
    (response) =>
      response.request().method() === "DELETE" &&
      /^\/calendar-events\/[^/]+$/.test(new URL(response.url()).pathname),
  );
  await confirm.getByRole("button", { name: "Удалить" }).click();
  expect((await deleteEventResponse).status()).toBe(200);
  await expect(calendar(page).locator(".schedule-event")).toHaveCount(0);
  expect(deleteRequests).toEqual([`/calendar-events/${eventId}`]);

  // Удаление воркспейса кнопкой в пункте селектора: выбирается основной.
  await page.getByRole("combobox", { name: "Воркспейс" }).click();
  const option = page.locator(".ant-select-item-option").filter({ hasText: workspaceName });
  await option.hover();
  await option.getByRole("button", { name: "Удалить" }).click();
  const confirmWorkspace = page.getByRole("dialog", {
    name: `Удалить воркспейс «${workspaceName}»?`,
  });
  const deleteWorkspaceResponse = page.waitForResponse(
    (response) =>
      response.request().method() === "DELETE" &&
      new URL(response.url()).pathname === `/calendar-workspaces/${workspaceId}`,
  );
  await confirmWorkspace.getByRole("button", { name: "Удалить" }).click();
  expect((await deleteWorkspaceResponse).status()).toBe(200);
  await expect(page).not.toHaveURL(/workspace=/);
  await expect(page.locator(".schedule-workspace-select")).toContainText("Основной");

  const listResponse = await request.get(`${API_BASE_URL}/calendar-workspaces`);
  expect(listResponse.status()).toBe(200);
  const workspaces = (await listResponse.json()) as IdCard[];
  expect(workspaces.map((item) => item.id)).not.toContain(workspaceId);
  created.workspaceId = null;

  expect(errors).toEqual([]);
});

test("расписание: документ не прокручивается, при нехватке места прокручивается календарь", async ({
  page,
  request,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await signIn(page, request);

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/schedule?week=${WEEK}`);
  await expect(page.locator(".schedule-workspace-select")).toContainText("Основной");
  await expect(calendar(page).getByRole("columnheader")).toHaveCount(7);
  expect(await documentScroll(page)).toEqual({ vertical: false, horizontal: false });

  await page.setViewportSize({ width: 800, height: 500 });
  await expect(calendar(page).getByRole("columnheader")).toHaveCount(7);
  expect(await documentScroll(page)).toEqual({ vertical: false, horizontal: false });

  const scrollers = await calendar(page).evaluate((root) =>
    [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))]
      .map((el) => {
        const style = getComputedStyle(el);
        return {
          vertical: /auto|scroll/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1,
          horizontal: /auto|scroll/.test(style.overflowX) && el.scrollWidth > el.clientWidth + 1,
        };
      })
      .reduce(
        (acc, item) => ({
          vertical: acc.vertical || item.vertical,
          horizontal: acc.horizontal || item.horizontal,
        }),
        { vertical: false, horizontal: false },
      ),
  );
  expect(scrollers).toEqual({ vertical: true, horizontal: true });

  const wednesday = await center(dayCell(page, WEDNESDAY));
  await page.mouse.move(wednesday.x, wednesday.y);
  await page.mouse.wheel(0, 400);
  await expect
    .poll(() =>
      calendar(page).evaluate((root) =>
        Array.from(root.querySelectorAll<HTMLElement>("*")).some((el) => el.scrollTop > 0),
      ),
    )
    .toBe(true);
  expect(await page.evaluate(() => document.scrollingElement?.scrollTop ?? 0)).toBe(0);
  expect(errors).toEqual([]);
});

async function expectEventColors(event: Locator, background: string) {
  await expect.poll(() => event.evaluate((element) => {
    let node: Element | null = element;
    while (node && getComputedStyle(node).backgroundColor === "rgba(0, 0, 0, 0)") {
      node = node.parentElement;
    }
    return node && getComputedStyle(node).backgroundColor;
  })).toBe(background);
  await expect(event.locator(".schedule-event__time")).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(event.locator(".schedule-event__title")).toHaveCSS("color", "rgb(255, 255, 255)");
}

/** Плашка статуса: текст и title — название, фон — contrast_color, текст — цвет статуса; время видно рядом. */
async function expectStatusBadge(event: Locator, name: string | null, color?: string) {
  const badge = event.locator(".schedule-event__status");
  if (name === null) {
    await expect(badge).toHaveCount(0);
    return;
  }
  await expect(badge).toHaveText(name);
  await expect(badge).toHaveAttribute("title", name);
  await expect(badge).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(badge).toHaveCSS("color", color!);
  await expect(event.locator(".schedule-event__time")).toBeVisible();
}

function statusRows(page: Page): Locator {
  return page.locator(".status-settings__open");
}

test("статусы занятий: настройки, ПКМ, перенос и удаление во всех воркспейсах", async ({ page, request }) => {
  await signIn(page, request);
  const stamp = Date.now();
  const name = `E2E статус ${stamp}`;
  const renamed = `E2E отмена ${stamp}`;
  const workspaces: string[] = [];
  let groupId: string | undefined;
  const url = `${API_BASE_URL}/user-settings/calendar-statuses`;
  const getSettings = async () => {
    const response = await request.get(url);
    expect(response.status()).toBe(200);
    return await response.json() as { id: string; statuses: { id: string; name: string }[] };
  };
  const second = `E2E порядок ${stamp}`;
  // В живой БД могут быть статусы пользователя: после сценария их порядок должен вернуться.
  const initialIds = (await getSettings()).statuses.map(({ id }) => id);
  try {
    const group = await request.post(`${API_BASE_URL}/student-groups`, {
      data: { name: `E2E группа ${stamp}`, comment: "", student_ids: [] },
    });
    expect(group.status()).toBe(200);
    groupId = (await group.json() as IdCard).id;
    for (let index = 0; index < 2; index++) {
      const workspace = await request.post(`${API_BASE_URL}/calendar-workspaces`, {
        data: { name: `E2E статус ${index} ${stamp}` },
      });
      expect(workspace.status()).toBe(200);
      const id = (await workspace.json() as IdCard).id;
      workspaces.push(id);
      const lesson = await request.post(`${API_BASE_URL}/calendar-workspaces/${id}/events`, {
        data: {
          student_id: null,
          group_id: groupId,
          starts_at: `${TUESDAY}T10:00:00Z`,
          ends_at: `${TUESDAY}T11:00:00Z`,
        },
      });
      expect(lesson.status()).toBe(200);
    }
    await page.goto("/schedule");
    await page.getByRole("link", { name: "Настройки" }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await page.reload();
    await expect(page.locator(".ant-menu-item-selected")).toHaveText(["Настройки"]);
    await page.getByRole("button", { name: "Добавить статус" }).click();
    const modal = page.getByRole("dialog");
    await modal.getByLabel("Название").fill(name);
    const colors = modal.getByRole("group", { name: "Цвет" }).getByRole("button");
    await expect(colors).toHaveText(["Синий", "Зелёный", "Красный", "Оранжевый"]);
    await expect(colors.first()).toHaveAttribute("aria-pressed", "true");
    await expect(colors.first()).toHaveCSS("background-color", "rgb(29, 78, 216)");
    const green = modal.getByRole("button", { name: "Зелёный" });
    await expect(green).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(green).toHaveCSS("color", "rgb(21, 128, 61)");
    await green.click();
    await expect(green).toHaveAttribute("aria-pressed", "true");
    await expect(green).toHaveCSS("background-color", "rgb(21, 128, 61)");
    await expect(colors.first()).toHaveAttribute("aria-pressed", "false");
    await modal.getByRole("button", { name: "Сохранить" }).click();
    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Добавить статус" }).click();
    await modal.getByLabel("Название").fill(second);
    await modal.getByRole("button", { name: "Оранжевый" }).click();
    await modal.getByRole("button", { name: "Сохранить" }).click();
    await expect(page.getByRole("button", { name: second, exact: true })).toBeVisible();
    await expect(statusRows(page).last()).toHaveText(second);

    // Перетаскивание за ручку в верхнюю половину строки name ставит second перед ней.
    const handle = page.getByRole("button", { name: `Переместить статус «${second}»` });
    const target = page.locator(".status-settings__row").filter({ hasText: name });
    const reorder = page.waitForResponse((response) =>
      response.url().endsWith("/calendar-statuses/order") && response.request().method() === "POST");
    await handle.dragTo(target, { targetPosition: { x: 40, y: 4 } });
    expect((await reorder).status()).toBe(200);
    const ordered = [...(await statusRows(page).allTextContents())];
    expect(ordered.slice(-2)).toEqual([second, name]);
    await page.reload();
    await expect(statusRows(page)).toHaveText(ordered);

    // Стрелка вниз на ручке возвращает second в конец, фокус остаётся на его ручке; ещё одна — без запроса.
    await handle.focus();
    const keyboardReorder = page.waitForResponse((response) => response.url().endsWith("/calendar-statuses/order"));
    await page.keyboard.press("ArrowDown");
    expect((await keyboardReorder).status()).toBe(200);
    await expect(statusRows(page).last()).toHaveText(second);
    await expect(handle).toBeFocused();
    // Для проверки меню снова ставим second перед name.
    const keyboardBack = page.waitForResponse((response) => response.url().endsWith("/calendar-statuses/order"));
    await page.keyboard.press("ArrowUp");
    expect((await keyboardBack).status()).toBe(200);
    await expect(statusRows(page)).toHaveText(ordered);

    const event = calendar(page).locator(".schedule-event");
    for (const [index, id] of workspaces.entries()) {
      await page.goto(`/schedule?week=${WEEK}&workspace=${id}`);
      await expectStatusBadge(event, null);
      await expectEventColors(event, "rgb(71, 85, 105)");
      await event.click({ button: "right" });
      if (index === 0) {
        await expect(page.locator(".ant-dropdown").getByRole("menuitem"))
          .toHaveText(["Без статуса", ...ordered, "Удалить занятие"]);
      }
      await page.getByRole("menuitem", { name, exact: true }).click();
      await expectStatusBadge(event, name, "rgb(21, 128, 61)");
      await expectEventColors(event, "rgb(21, 128, 61)");
    }
    const from = await center(event);
    const thursday = await center(dayCell(page, THURSDAY));
    const move = page.waitForResponse(isTimeChange);
    await drag(page, from, { x: thursday.x, y: from.y });
    expect((await move).status()).toBe(200);
    await page.reload();
    await expectStatusBadge(dayCell(page, THURSDAY).locator(".schedule-event"), name, "rgb(21, 128, 61)");
    await page.getByRole("link", { name: "Настройки" }).click();
    await page.getByRole("button", { name, exact: true }).click();
    await modal.getByLabel("Название").fill(renamed);
    await expect(modal.getByRole("button", { name: "Зелёный" })).toHaveAttribute("aria-pressed", "true");
    await modal.getByRole("button", { name: "Красный" }).click();
    await modal.getByRole("button", { name: "Сохранить" }).click();
    await expect(page.getByRole("button", { name: renamed, exact: true })).toBeVisible();
    await expect(statusRows(page)).toHaveText(ordered.map((item) => item === name ? renamed : item));
    for (const id of workspaces) {
      await page.goto(`/schedule?week=${WEEK}&workspace=${id}`);
      await expectStatusBadge(event, renamed, "rgb(185, 28, 28)");
      await expectEventColors(event, "rgb(185, 28, 28)");
    }
    await page.getByRole("link", { name: "Настройки" }).click();
    await page.getByRole("button", { name: renamed, exact: true }).click();
    await modal.getByRole("button", { name: "Удалить" }).click();
    await page.getByRole("dialog", { name: "Удалить статус?" }).getByRole("button", { name: "Удалить" }).click();
    await expect(modal).toHaveCount(0);
    await expect(page.getByRole("button", { name: renamed, exact: true })).toHaveCount(0);
    for (const id of workspaces) {
      await page.goto(`/schedule?week=${WEEK}&workspace=${id}`);
      await expectStatusBadge(event, null);
      await expectEventColors(event, "rgb(71, 85, 105)");
    }
  } finally {
    const data = await getSettings();
    const own = data.statuses.filter((item) => [name, renamed, second].includes(item.name));
    for (const status of own) {
      await request.post(`${API_BASE_URL}/user-settings/${data.id}/calendar-statuses/remove`, { data: { id: status.id } });
    }
    const rest = (await getSettings()).statuses.map(({ id }) => id);
    const restored = initialIds.filter((id) => rest.includes(id));
    if (restored.length === rest.length && restored.some((id, index) => id !== rest[index])) {
      await request.post(`${API_BASE_URL}/user-settings/${data.id}/calendar-statuses/order`, { data: { ids: restored } });
    }
    expect((await getSettings()).statuses.map(({ id }) => id)).toEqual(restored);
    for (const id of workspaces) {
      await request.delete(`${API_BASE_URL}/calendar-workspaces/${id}`);
    }
    if (groupId) await request.delete(`${API_BASE_URL}/student-groups/${groupId}`);
  }
});

test("подробности занятия: создание с группой, подсказка и сохранение комментария", async ({ page, request }) => {
  await signIn(page, request);
  const name = `E2E подробности ${Date.now()}`;
  const settingsUrl = `${API_BASE_URL}/user-settings/calendar-statuses`;
  const settings = await request.get(settingsUrl);
  expect(settings.status()).toBe(200);
  const statusUrl = `${API_BASE_URL}/user-settings/${(await settings.json() as IdCard).id}/calendar-statuses`;
  let workspaceId: string | undefined;
  let groupId: string | undefined;
  let statusId: string | undefined;

  try {
    const workspace = await request.post(`${API_BASE_URL}/calendar-workspaces`, { data: { name } });
    expect(workspace.status()).toBe(200);
    workspaceId = (await workspace.json() as IdCard).id;
    const group = await request.post(`${API_BASE_URL}/student-groups`, {
      data: { name, comment: "", student_ids: [] },
    });
    expect(group.status()).toBe(200);
    groupId = (await group.json() as IdCard).id;
    const createdStatus = await request.post(statusUrl, { data: { name, color: "green" } });
    expect(createdStatus.status()).toBe(200);
    const { statuses } = await createdStatus.json() as { statuses: Array<IdCard & { name: string }> };
    statusId = statuses.find((status) => status.name === name)?.id;
    expect(statusId).toBeTruthy();

    await page.goto(`/schedule?week=${WEEK}&workspace=${workspaceId}`);
    const header = calendar(page).locator(`[role="columnheader"][data-date="${TUESDAY}"]`);
    await header.getByRole("button", { name: "Добавить занятие" }).click();
    const create = page.getByRole("dialog", { name: "Новое занятие" });
    await expect(create).toHaveClass(/ant-drawer-section/);
    await create.getByRole("combobox", { name: "Ученик или группа" }).fill(name);
    await page.locator(`.ant-select-item-option[title="Г: ${name}"]`).click();
    await fillTime(create, "Начало", "10:00");
    await create.getByRole("combobox", { name: "Статус" }).click();
    await page.getByText(name, { exact: true }).filter({ visible: true }).last().click();
    const initialComment = "Начало комментария\n<b>" + "длинноеслово".repeat(30) + "</b>";
    await create.getByLabel("Комментарий").fill(initialComment);

    const created = page.waitForResponse((response) =>
      response.request().method() === "POST" && new URL(response.url()).pathname.endsWith(`/${workspaceId}/events`));
    await create.getByRole("button", { name: "Создать" }).click();
    const result = await created;
    expect(result.status()).toBe(200);
    const eventId = (await result.json() as IdCard).id;
    const eventUrl = `${API_BASE_URL}/calendar-events/${eventId}`;
    await expect(create).toBeHidden();

    await page.reload();
    const event = calendar(page).locator(".schedule-event").filter({ hasText: name });
    await expectEventColors(event, "rgb(21, 128, 61)");
    await expectStatusBadge(event, name, "rgb(21, 128, 61)");
    const preview = event.locator(".schedule-event__comment");
    await expect(preview).toContainText("Начало комментария");
    await expect(preview).toHaveCSS("text-overflow", "ellipsis");
    await event.hover();
    const tooltip = page.locator(".schedule-event-comment-tooltip");
    await expect(tooltip).toBeVisible();
    expect(await tooltip.textContent()).toBe(initialComment);
    await expect(tooltip).toHaveCSS("white-space", "pre-wrap");
    await expect(tooltip).toHaveCSS("overflow-wrap", "anywhere");

    await event.click();
    const details = page.getByRole("dialog", { name: "Подробности занятия" });
    const comment = details.getByLabel("Комментарий");
    await expect(details.getByLabel("Ученик или группа")).toHaveValue(name);
    await expect(details.getByLabel("Время")).toHaveValue("10:00–11:00");
    await expect(comment).toHaveValue(initialComment);
    await comment.fill("Отменённый черновик");
    await details.getByRole("button", { name: "Отмена" }).click();
    await expect(details).toBeHidden();

    await event.click();
    await expect(comment).toHaveValue(initialComment);
    const longComment = "😀".repeat(2046) + "\n";
    await comment.fill(longComment + "а");
    const save = details.getByRole("button", { name: "Сохранить" });
    await expect(save).toBeDisabled();
    await comment.fill(longComment);
    await details.getByRole("combobox", { name: "Статус" }).click();
    await page.locator('.ant-select-item-option[title="Без статуса"]').click();
    await save.click();
    await expect(details).toBeHidden();
    await expectStatusBadge(event, null);

    const oversize = await request.post(`${eventUrl}/details`, {
      data: { status_id: statusId, comment: longComment + "а" },
    });
    expect(oversize.status()).toBe(400);
    await page.reload();
    await expectStatusBadge(event, null);
    await event.click({ button: "right" });
    await page.getByRole("menuitem", { name }).click();
    await expectStatusBadge(event, name, "rgb(21, 128, 61)");

    const from = await center(event);
    const thursday = await center(dayCell(page, THURSDAY));
    const moved = page.waitForResponse(isTimeChange);
    await drag(page, from, { x: thursday.x, y: from.y });
    const movedResult = await moved;
    expect(movedResult.status()).toBe(200);
    expect((await movedResult.json() as { comment: string }).comment).toBe(longComment);
    await event.click();
    await expect(comment).toHaveValue(longComment);
    await comment.fill("");
    await save.click();
    await expect(details).toBeHidden();
    await page.reload();
    await expect(event).toBeVisible();
    await expect(preview).toHaveCount(0);
    await event.hover();
    await expect(tooltip).toHaveCount(0);

    // Низкие карточки должны показывать обе строки целиком, даже когда
    // FullCalendar обрезает содержимое по фактической высоте события.
    await page.setViewportSize({ width: 940, height: 720 });
    for (const [minutes, day] of [[15, TUESDAY], [30, WEDNESDAY]] as const) {
      const startsAt = await localTime(page, day, 12, 0);
      const endsAt = await localTime(page, day, 12, minutes);
      const compactResponse = await request.post(`${API_BASE_URL}/calendar-workspaces/${workspaceId}/events`, {
        data: {
          group_id: groupId,
          status_id: statusId,
          comment: initialComment,
          starts_at: new Date(startsAt).toISOString(),
          ends_at: new Date(endsAt).toISOString(),
        },
      });
      expect(compactResponse.status()).toBe(200);
    }
    await page.reload();
    for (const day of [TUESDAY, WEDNESDAY]) {
      const compact = dayCell(page, day).locator(".schedule-event").filter({ hasText: name });
      await compact.scrollIntoViewIfNeeded();
      const compactPreview = compact.locator(".schedule-event__comment");
      await expect(compactPreview).toContainText("Начало комментария");
      for (const part of ["time", "title", "status", "comment"]) {
        await expect(compact.locator(`.schedule-event__${part}`)).toBeInViewport({ ratio: 1 });
      }
    }
    await dayCell(page, TUESDAY).locator(".schedule-event").hover();
    await expect(tooltip).toHaveText(initialComment);
  } finally {
    if (workspaceId) await request.delete(`${API_BASE_URL}/calendar-workspaces/${workspaceId}`);
    if (groupId) await request.delete(`${API_BASE_URL}/student-groups/${groupId}`);
    if (statusId) await request.post(`${statusUrl}/remove`, { data: { id: statusId } });
  }
});
