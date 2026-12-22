import type { APIRequestContext, Locator, Page, Response } from "@playwright/test";
import { expect, fillSecret, test } from "./support/fixtures";

const API_BASE_URL = (
  process.env.PLAYWRIGHT_API_URL ?? "http://127.0.0.1:8400"
).replace(/\/+$/, "");

/** Недели применения — во временном воркспейсе, реальные занятия не затрагиваются. */
const START_WEEK = "2027-01-11";
/** Опорная неделя календаря шаблона: понедельник 01.01.2001. */
const REF_MONDAY = "2001-01-01";
const REF_TUESDAY = "2001-01-02";
const REF_WEDNESDAY = "2001-01-03";

type AuthStatus = {
  enabled: boolean;
  authenticated: boolean;
};

type IdCard = { id: string };

type TemplateTimeBody = { weekday: number; start_minute: number; end_minute: number };

type Point = { x: number; y: number };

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

async function createCard(request: APIRequestContext, path: string, data: object): Promise<string> {
  const response = await request.post(`${API_BASE_URL}${path}`, { data });
  expect(response.status()).toBe(200);
  return ((await response.json()) as IdCard).id;
}

function calendar(page: Page): Locator {
  return page.getByTestId("schedule-calendar");
}

function dayCell(page: Page, date: string): Locator {
  return calendar(page).locator(`[role="cell"][data-date="${date}"]`);
}

function mainMenuSelected(page: Page): Locator {
  return page.getByRole("navigation", { name: "Главное меню" }).locator(".ant-menu-item-selected");
}

async function slotHeight(page: Page): Promise<number> {
  const first = await calendar(page).locator('[data-time="10:00:00"]').first().boundingBox();
  const second = await calendar(page).locator('[data-time="10:30:00"]').first().boundingBox();
  expect(first).not.toBeNull();
  expect(second).not.toBeNull();
  return second!.y - first!.y;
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

/** Нижняя ручка изменения занятия: классы FullCalendar 7 хешированы. */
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

function isTemplateTimeChange(response: Response): boolean {
  return (
    response.request().method() === "POST" &&
    /\/calendar-template-events\/[^/]+\/time$/.test(new URL(response.url()).pathname)
  );
}

function isPost(path: string | RegExp) {
  return (response: Response) => {
    const pathname = new URL(response.url()).pathname;
    return (
      response.request().method() === "POST" &&
      (typeof path === "string" ? pathname === path : path.test(pathname))
    );
  };
}

/** Время в поле TimePicker фиксируется при потере фокуса. */
async function fillTime(dialog: Locator, label: string, value: string): Promise<void> {
  const input = dialog.getByLabel(label);
  await input.click();
  await input.fill(value);
  await input.press("Tab");
  await expect(input).toHaveValue(value);
}

async function addTemplateEvent(
  page: Page,
  day: string,
  weekday: string,
  search: string,
  option: string,
  start: string,
): Promise<void> {
  await calendar(page)
    .locator(`[role="columnheader"][data-date="${day}"]`)
    .getByRole("button", { name: "Добавить занятие" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Новое занятие" });
  await expect(dialog.getByLabel("День недели")).toHaveValue(weekday);
  await dialog.getByRole("combobox", { name: "Ученик или группа" }).click();
  await page.keyboard.type(search);
  await page.locator(`.ant-select-item-option[title="${option}"]`).click();
  await fillTime(dialog, "Начало", start);
  const created = page.waitForResponse(isPost(/^\/calendar-template-weeks\/[^/]+\/events$/));
  await dialog.getByRole("button", { name: "Создать" }).click();
  expect((await created).status()).toBe(200);
  await expect(dialog).toBeHidden();
}

const created: {
  templateId: string | null;
  workspaceId: string | null;
  studentId: string | null;
  groupId: string | null;
} = { templateId: null, workspaceId: null, studentId: null, groupId: null };

test.afterEach(async ({ request }) => {
  const { templateId, workspaceId, studentId, groupId } = created;
  created.templateId = null;
  created.workspaceId = null;
  created.studentId = null;
  created.groupId = null;
  const paths = [
    templateId && `/calendar-templates/${templateId}`,
    workspaceId && `/calendar-workspaces/${workspaceId}`,
    studentId && `/students/${studentId}`,
    groupId && `/student-groups/${groupId}`,
  ].filter((path): path is string => Boolean(path));
  for (const path of paths) {
    const response = await request.delete(`${API_BASE_URL}${path}`);
    expect(response.status(), `удаление ${path}`).toBe(200);
  }
  if (templateId) {
    const list = await request.get(`${API_BASE_URL}/calendar-templates`);
    expect(((await list.json()) as IdCard[]).map((item) => item.id)).not.toContain(templateId);
  }
});

test("шаблоны: цикл из двух недель, применение с пропуском, повтор без дублей, удалённый участник, возврат", async ({
  page,
  request,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  const applyRequests: string[] = [];
  page.on("request", (req) => {
    if (req.method() === "POST" && /\/apply$/.test(new URL(req.url()).pathname)) {
      applyRequests.push(req.postData() ?? "");
    }
  });

  await signIn(page, request);

  const stamp = Date.now();
  const workspaceName = `E2E шаблоны ${stamp}`;
  const templateName = `E2E цикл ${stamp}`;
  const groupName = `E2E группа ${stamp}`;
  const student = {
    last_name: `E2E${stamp}`,
    first_name: "Шаблон",
    middle_name: "Тестович",
    comment: "",
    group_ids: [],
  };
  const studentLabel = `${student.last_name} ${student.first_name} Т.`;

  created.studentId = await createCard(request, "/students", student);
  created.groupId = await createCard(request, "/student-groups", {
    name: groupName,
    comment: "",
    student_ids: [],
  });
  const workspaceId = await createCard(request, "/calendar-workspaces", { name: workspaceName });
  created.workspaceId = workspaceId;
  // Вторая неделя применения частично занята одним занятием — она должна пропуститься целиком.
  await createCard(request, `/calendar-workspaces/${workspaceId}/events`, {
    student_id: null,
    group_id: created.groupId,
    starts_at: "2027-01-20T09:00:00Z",
    ends_at: "2027-01-20T10:00:00Z",
  });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/schedule?workspace=${workspaceId}&week=${START_WEEK}`);
  await expect(page.locator(".schedule-workspace-select")).toContainText(workspaceName);
  await page.getByRole("link", { name: "Шаблоны" }).click();
  await expect(page).toHaveURL(
    new RegExp(`/schedule/templates\\?workspace=${workspaceId}&week=${START_WEEK}$`),
  );
  await expect(mainMenuSelected(page)).toHaveText(["Расписание"]);

  // Создание шаблона на две недели из селектора.
  await page.getByRole("combobox", { name: "Шаблон" }).click();
  await page.locator(".ant-select-item-option").filter({ hasText: "Добавить шаблон" }).click();
  const templateDialog = page.getByRole("dialog", { name: "Новый шаблон" });
  await templateDialog.getByLabel("Наименование").fill(templateName);
  await templateDialog.getByLabel("Число недель").fill("2");
  const templateResponse = page.waitForResponse(isPost("/calendar-templates"));
  await templateDialog.getByRole("button", { name: "Создать" }).click();
  const templateCreated = await templateResponse;
  expect(templateCreated.status()).toBe(200);
  const templateId = ((await templateCreated.json()) as IdCard).id;
  created.templateId = templateId;
  await expect(templateDialog).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`template=${templateId}`));
  const weekLabel = page.getByTestId("template-week-label");
  await expect(weekLabel).toHaveText("Неделя 1 из 2");
  const mondayHeader = calendar(page).getByRole("columnheader").first();
  await expect(mondayHeader.locator(".schedule-day-header__title")).toHaveText("Пн");
  await expect(mondayHeader).toHaveAccessibleName("Пн Добавить занятие");

  // Неделя 1: занятие ученика создаётся во вторник, переносится на понедельник и растягивается.
  await addTemplateEvent(
    page,
    REF_TUESDAY,
    "Вторник",
    student.last_name,
    `У: ${studentLabel.slice(0, -1)}`,
    "10:00",
  );
  const studentEvent = calendar(page).locator(".schedule-event").filter({ hasText: studentLabel });
  await expect(dayCell(page, REF_TUESDAY).locator(".schedule-event")).toHaveCount(1);
  await expect(studentEvent).toContainText("10:00–11:00");

  const from = await center(studentEvent);
  const monday = await center(dayCell(page, REF_MONDAY));
  const moveResponse = page.waitForResponse(isTemplateTimeChange);
  await drag(page, from, { x: monday.x, y: from.y });
  const moved = await moveResponse;
  expect(moved.status()).toBe(200);
  expect(moved.request().postDataJSON() as TemplateTimeBody).toEqual({
    weekday: 1,
    start_minute: 600,
    end_minute: 660,
  });
  await expect(dayCell(page, REF_MONDAY).locator(".schedule-event")).toHaveCount(1);
  await expect(dayCell(page, REF_TUESDAY).locator(".schedule-event")).toHaveCount(0);

  const handle = await endResizeHandle(studentEvent);
  const resizeResponse = page.waitForResponse(isTemplateTimeChange);
  await drag(page, handle, { x: handle.x, y: handle.y + (await slotHeight(page)) });
  const resized = await resizeResponse;
  expect(resized.status()).toBe(200);
  const resizedBody = resized.request().postDataJSON() as TemplateTimeBody;
  expect(resizedBody.weekday).toBe(1);
  expect(resizedBody.start_minute).toBe(600);
  expect(resizedBody.end_minute).toBeGreaterThan(660);
  expect(resizedBody.end_minute).toBeLessThanOrEqual(690);

  // Неделя 2: занятие группы в среду; перезагрузка сохраняет шаблон и неделю цикла.
  await page.getByRole("button", { name: "Следующая неделя цикла" }).click();
  await expect(weekLabel).toHaveText("Неделя 2 из 2");
  await expect(calendar(page).locator(".schedule-event")).toHaveCount(0);
  await addTemplateEvent(page, REF_WEDNESDAY, "Среда", groupName, `Г: ${groupName}`, "12:00");
  await expect(dayCell(page, REF_WEDNESDAY).locator(".schedule-event")).toContainText(groupName);

  await page.reload();
  await expect(page).toHaveURL(new RegExp(`template=${templateId}&templateWeek=2$`));
  await expect(weekLabel).toHaveText("Неделя 2 из 2");
  await expect(page.locator(".schedule-template-select")).toContainText(templateName);
  await expect(dayCell(page, REF_WEDNESDAY).locator(".schedule-event")).toContainText("12:00–13:00");
  await expect(
    page.getByRole("navigation", { name: "Главное меню" }).getByRole("menuitem"),
  ).toHaveText(["Проекты", "Расписание", "Ученики", "Настройки"]);
  await expect(mainMenuSelected(page)).toHaveText(["Расписание"]);

  // Применение на пять недель: вторая занята и пропускается, цикл не сдвигается.
  const applyDialog = page.getByRole("dialog", { name: `Применить шаблон «${templateName}»` });
  const applyPath = `/calendar-templates/${templateId}/apply`;
  const timezone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);

  async function apply(weeks: string): Promise<Response> {
    await page.getByRole("button", { name: "Применить шаблон" }).click();
    await expect(applyDialog).toBeVisible();
    await expect(applyDialog.locator(".schedule-workspace-select, .ant-select").first()).toContainText(
      workspaceName,
    );
    await expect(applyDialog.getByLabel("Число недель")).toHaveValue("2");
    await expect(applyDialog.getByLabel("Часовой пояс")).toHaveValue(timezone);
    await expect(applyDialog).toContainText("пропускаются целиком");
    await applyDialog.getByLabel("Число недель").fill(weeks);
    const response = page.waitForResponse(isPost(applyPath));
    await applyDialog.getByRole("button", { name: "Применить", exact: true }).click();
    return response;
  }

  const first = await apply("5");
  expect(first.status()).toBe(200);
  expect(first.request().postDataJSON()).toEqual({
    workspace_id: workspaceId,
    start_week: START_WEEK,
    weeks_count: 5,
    timezone,
  });
  expect(await first.json()).toEqual({ created_events: 4, skipped_weeks: 1 });
  await expect(applyDialog).toBeHidden();
  await expect(page.getByText("Создано занятий: 4. Пропущено занятых недель: 1.")).toBeVisible();

  const second = await apply("5");
  expect(second.status()).toBe(200);
  expect(await second.json()).toEqual({ created_events: 0, skipped_weeks: 5 });
  await expect(page.getByText("Создано занятий: 0. Пропущено занятых недель: 5.")).toBeVisible();

  // Удалённый ученик на переносимой неделе (7-я неделя = неделя 1 цикла): ничего не создаётся.
  const studentDeleted = await request.delete(`${API_BASE_URL}/students/${created.studentId}`);
  expect(studentDeleted.status()).toBe(200);
  created.studentId = null;
  const third = await apply("7");
  expect(third.status()).toBe(400);
  await expect(applyDialog).toBeVisible();
  await expect(applyDialog).toContainText("В шаблоне есть занятие удалённого ученика");
  await expect(applyDialog).toContainText("Занятия не созданы");

  // Смена воркспейса в окне и отмена не отправляют запрос.
  await applyDialog.getByRole("combobox", { name: "Воркспейс" }).click();
  await page.locator(".ant-select-item-option").filter({ hasText: /^Основной$/ }).click();
  await applyDialog.getByRole("button", { name: "Отмена" }).click();
  await expect(applyDialog).toBeHidden();
  expect(applyRequests).toHaveLength(3);

  // Возврат в исходные воркспейс и неделю: расписание показывает созданные занятия.
  await page.getByRole("link", { name: "Вернуться в расписание" }).click();
  await expect(page).toHaveURL(
    new RegExp(`/schedule\\?workspace=${workspaceId}&week=${START_WEEK}$`),
  );
  await expect(mainMenuSelected(page)).toHaveText(["Расписание"]);
  await expect(page.locator(".schedule-workspace-select")).toContainText(workspaceName);
  const startEvent = dayCell(page, START_WEEK).locator(".schedule-event");
  await expect(startEvent).toHaveCount(1);
  await expect(startEvent.locator(".schedule-event__status")).toHaveCount(0);
  await expect(startEvent).toContainText("10:00–");
  await expect(calendar(page).locator(".schedule-event")).toHaveCount(1);

  const next = page.getByRole("button", { name: "Следующая неделя", exact: true });
  await next.click();
  await expect(page).toHaveURL(/week=2027-01-18/);
  await expect(calendar(page).locator(".schedule-event")).toHaveCount(1);
  await expect(dayCell(page, "2027-01-20").locator(".schedule-event")).toContainText(groupName);
  await next.click();
  await expect(page).toHaveURL(/week=2027-01-25/);
  await expect(dayCell(page, "2027-01-25").locator(".schedule-event")).toHaveCount(1);
  await expect(calendar(page).locator(".schedule-event")).toHaveCount(1);
  await next.click();
  await expect(page).toHaveURL(/week=2027-02-01/);
  await expect(dayCell(page, "2027-02-03").locator(".schedule-event")).toContainText(groupName);
  await expect(calendar(page).locator(".schedule-event")).toHaveCount(1);

  // Прямой вход без параметров: возврат в /schedule.
  await page.goto(`/schedule/templates?template=${templateId}`);
  await expect(mainMenuSelected(page)).toHaveText(["Расписание"]);
  await expect(page.getByTestId("template-week-label")).toHaveText("Неделя 1 из 2");
  await page.getByRole("link", { name: "Вернуться в расписание" }).click();
  await expect(page).toHaveURL(/\/schedule$/);

  expect(errors).toEqual([]);
});
