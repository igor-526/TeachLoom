import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfigProvider } from "antd";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppProviders } from "@/app/AppProviders";
import { server } from "@/test/msw";
import { getTestUrl, setTestUrl } from "@/test/navigation";
import { ProjectsScreen } from "./ProjectsScreen";

vi.mock("next/navigation", async () => {
  const { navigationModule } = await import("@/test/navigation");
  return navigationModule;
});

vi.mock("next/link", async () => {
  const { TestLink } = await import("@/test/navigation");
  return { default: TestLink };
});

const BASE = "http://api.test";
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const D = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const MISSING = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

function folder(id: string, name: string, parentId: string | null, description = "") {
  return {
    id,
    name,
    description,
    parent_id: parentId,
    created_at: "2026-12-01T10:00:00Z",
    updated_at: "2026-12-01T10:00:00Z",
  };
}

const FOLDER_A = folder(A, "Уроки", null, "Все уроки");
const FOLDER_B = folder(B, "Неделя 1", A);
const FOLDER_C = folder(C, "Понедельник", B);
const FOLDER_D = folder(D, "Архив", null);

const DETAILS: Record<string, object> = {
  [A]: { ...FOLDER_A, path: [] },
  [B]: { ...FOLDER_B, path: [FOLDER_A] },
  [C]: { ...FOLDER_C, path: [FOLDER_A, FOLDER_B] },
  [D]: { ...FOLDER_D, path: [] },
};

const CHILDREN: Record<string, object[]> = {
  "": [FOLDER_A, FOLDER_D],
  [A]: [FOLDER_B],
  [B]: [FOLDER_C],
  [C]: [],
  [D]: [],
};

function project(name: string, title: string, language: "" | "EN" | "CN" = "EN") {
  return {
    project_name: name,
    presentation_url: `http://127.0.0.1:8480/${name}/`,
    language,
    name: title,
    description: "",
    created_at: "2026-12-01T10:00:00Z",
    updated_at: "2026-12-01T10:00:00Z",
  };
}

const ALPHA = project("alpha", "Проект Альфа");
const BETA = project("beta", "Проект Бета", "CN");
const GAMMA = project("gamma", "Проект Гамма");

const PROJECTS_BY_FOLDER: Record<string, object[]> = {
  "": [ALPHA, BETA, GAMMA],
  [A]: [ALPHA, BETA],
  [B]: [GAMMA],
  [C]: [],
  [D]: [],
};

type SeenRequest = { method: string; path: string; search: string; body?: unknown };

let seen: SeenRequest[] = [];

function searchOf(method: string, path: string): string[] {
  return seen
    .filter((item) => item.method === method && item.path === path)
    .map((item) => item.search);
}

function actionBodies(): unknown[] {
  return seen
    .filter((item) => item.method === "POST" && item.path === "/folders/actions")
    .map((item) => item.body);
}

function renderScreen(url = "/") {
  setTestUrl(url);
  return render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <AppProviders>
        <ProjectsScreen />
      </AppProviders>
    </ConfigProvider>,
  );
}

function rowOf(text: string): HTMLElement {
  const row = screen.getByText(text).closest("tr");
  expect(row).not.toBeNull();
  return row as HTMLElement;
}

function bodyRows(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(".ant-table-tbody tr.ant-table-row"),
  );
}

describe("ProjectsScreen: папки", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = BASE;
    seen = [];
    server.use(
      http.get(`${BASE}/folders`, ({ request }) => {
        const url = new URL(request.url);
        seen.push({ method: "GET", path: "/folders", search: url.search });
        return HttpResponse.json(CHILDREN[url.searchParams.get("parent_id") ?? ""] ?? []);
      }),
      http.get(`${BASE}/folders/:folderId`, ({ params }) => {
        const id = String(params.folderId);
        seen.push({ method: "GET", path: `/folders/${id}`, search: "" });
        const detail = DETAILS[id];
        return detail
          ? HttpResponse.json(detail)
          : HttpResponse.json({ detail: "Папка не найдена" }, { status: 404 });
      }),
      http.get(`${BASE}/projects`, ({ request }) => {
        const url = new URL(request.url);
        seen.push({ method: "GET", path: "/projects", search: url.search });
        return HttpResponse.json(
          PROJECTS_BY_FOLDER[url.searchParams.get("folder_id") ?? ""] ?? [],
        );
      }),
      http.post(`${BASE}/folders/actions`, async ({ request }) => {
        seen.push({
          method: "POST",
          path: "/folders/actions",
          search: "",
          body: await request.json(),
        });
        return HttpResponse.json({ status: "ok" });
      }),
      http.post(`${BASE}/folders`, async ({ request }) => {
        const body = (await request.json()) as { name: string; description: string; parent_id: string | null };
        seen.push({ method: "POST", path: "/folders", search: "", body });
        return HttpResponse.json(folder(MISSING, body.name, body.parent_id, body.description));
      }),
      http.post(`${BASE}/folders/:folderId`, async ({ request, params }) => {
        const body = (await request.json()) as { name: string; description: string };
        seen.push({ method: "POST", path: `/folders/${String(params.folderId)}`, search: "", body });
        return HttpResponse.json(folder(String(params.folderId), body.name, null, body.description));
      }),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.NEXT_PUBLIC_API_BASE_URL;
  });

  describe("навигация и крошки", () => {
    it("в корне крошки — один текст «Проекты», папки над проектами без folder_id", async () => {
      const { container } = renderScreen();

      await screen.findByText("Уроки");
      await screen.findByRole("link", { name: "Проект Альфа" });
      const crumbs = screen.getByRole("navigation", { name: "Путь к папке" });
      expect(within(crumbs).queryAllByRole("link")).toHaveLength(0);
      expect(within(crumbs).getByText("Проекты")).toHaveAttribute("aria-current", "page");

      const rows = bodyRows(container);
      expect(rows.map((row) => row.getAttribute("data-row-key"))).toEqual([
        `folder:${A}`,
        `folder:${D}`,
        "project:alpha",
        "project:beta",
        "project:gamma",
      ]);
      expect(rows[0]).toHaveClass("projects-row--folder");
      const table = container.querySelector<HTMLElement>(".projects-table");
      for (const variable of [
        "--projects-folder-bg",
        "--projects-drop-bg",
        "--projects-drop-border",
      ]) {
        expect(table?.style.getPropertyValue(variable)).toMatch(/^#|^rgb/);
      }
      expect(rows[2]).toHaveClass("projects-row--project");
      expect(screen.getByTestId(`folder-icon-${A}`)).toHaveAttribute("aria-label", "Папка");
      expect(searchOf("GET", "/folders")).toEqual([""]);
      expect(searchOf("GET", "/projects")).toEqual([""]);
    });

    it("во вложенной папке показывает путь «Проекты / Уроки / Неделя 1 / Понедельник» и переходит по крошке", async () => {
      const user = userEvent.setup();
      renderScreen(`/?folder=${C}`);

      const crumbs = await screen.findByRole("navigation", { name: "Путь к папке" });
      await within(crumbs).findByText("Понедельник");
      expect(within(crumbs).getAllByRole("link").map((link) => link.textContent)).toEqual([
        "Проекты",
        "Уроки",
        "Неделя 1",
      ]);
      expect(within(crumbs).getByText("Понедельник").closest("a")).toBeNull();
      await waitFor(() => expect(searchOf("GET", "/folders")).toContain(`?parent_id=${C}`));
      expect(searchOf("GET", "/projects")).toContain(`?folder_id=${C}`);

      await user.click(within(crumbs).getByRole("link", { name: "Уроки" }));
      expect(getTestUrl()).toBe(`/?folder=${A}`);
      await screen.findByText("Неделя 1");
      await waitFor(() =>
        expect(searchOf("GET", "/projects")).toContain(`?folder_id=${A}`),
      );

      await user.click(screen.getByRole("link", { name: "Проекты" }));
      expect(getTestUrl()).toBe("/");
      await screen.findByText("Архив");
      expect(searchOf("GET", "/projects").at(-1)).toBe("");
    });

    it("обрезает длинное имя в крошках с подсказкой полного текста", async () => {
      const long = "Очень длинное наименование папки для крошек";
      server.use(
        http.get(`${BASE}/folders/:folderId`, () =>
          HttpResponse.json({ ...folder(A, long, null), path: [] }),
        ),
      );
      const user = userEvent.setup();
      renderScreen(`/?folder=${A}`);

      const crumbs = await screen.findByRole("navigation", { name: "Путь к папке" });
      const label = await within(crumbs).findByText(/^Очень длинное.*\.\.\.$/);
      await user.hover(label);
      expect(await screen.findByRole("tooltip")).toHaveTextContent(long);
    });

    it("для неизвестной папки показывает «Папка не найдена» со ссылкой на корень", async () => {
      const user = userEvent.setup();
      renderScreen(`/?folder=${MISSING}`);

      expect(await screen.findByText("Папка не найдена", { selector: ".ant-result-title" })).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: "Проект Альфа" })).not.toBeInTheDocument();
      expect(searchOf("GET", "/projects")).toEqual([]);
      expect(searchOf("GET", "/folders")).toEqual([]);
      expect(screen.getByRole("button", { name: "Создать папку" })).toBeDisabled();

      await user.click(screen.getByRole("link", { name: "Перейти в «Проекты»" }));
      expect(getTestUrl()).toBe("/");
      await screen.findByRole("link", { name: "Проект Альфа" });
    });

    it("переход по строке папки меняет адрес и не открывает Drawer, «Назад» возвращает уровень", async () => {
      const user = userEvent.setup();
      renderScreen();

      await user.click(await screen.findByText("Уроки"));
      expect(getTestUrl()).toBe(`/?folder=${A}`);
      await screen.findByText("Неделя 1");
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(seen.some((item) => item.path.startsWith("/projects/"))).toBe(false);

      act(() => setTestUrl("/"));
      await screen.findByText("Архив");
    });
  });

  describe("фильтры, режим и сброс", () => {
    it("переключатель глобальной фильтрации: по умолчанию контурный, включение закрашивает и меняет подсказку", async () => {
      const user = userEvent.setup();
      renderScreen();
      await screen.findByText("Уроки");

      const toggle = screen.getByRole("button", { name: "Глобальная фильтрация" });
      expect(toggle).toHaveAttribute("aria-pressed", "false");
      expect(toggle).toHaveClass("ant-btn-variant-outlined");
      await user.hover(toggle);
      expect(await screen.findByRole("tooltip")).toHaveTextContent(
        "Глобальная фильтрация выключена",
      );

      await user.click(toggle);
      expect(toggle).toHaveAttribute("aria-pressed", "true");
      expect(toggle).toHaveClass("ant-btn-variant-solid");
      await waitFor(() =>
        expect(
          screen.getAllByRole("tooltip").some((tip) =>
            tip.textContent?.includes("применяются ко всем проектам"),
          ),
        ).toBe(true),
      );
    });

    it("фильтр «Язык» не уходит в GET /folders, сортировка по языку не сортирует папки, папки всегда сверху", async () => {
      const user = userEvent.setup();
      const { container } = renderScreen();
      await screen.findByText("Уроки");

      await user.click(screen.getByRole("button", { name: "Фильтр по языку" }));
      await user.click(await screen.findByRole("checkbox", { name: "Английский" }));
      await waitFor(() => expect(searchOf("GET", "/projects").at(-1)).toBe("?language=EN"));
      expect(searchOf("GET", "/folders").every((search) => search === "")).toBe(true);

      await user.click(screen.getByRole("button", { name: "Сортировать по языку" }));
      await waitFor(() =>
        expect(searchOf("GET", "/projects").at(-1)).toBe(
          "?language=EN&sort_by=language&sort_dir=asc",
        ),
      );
      expect(searchOf("GET", "/folders").every((search) => search === "")).toBe(true);

      await user.click(screen.getByRole("button", { name: "Сортировать по описанию" }));
      await waitFor(() =>
        expect(searchOf("GET", "/folders").at(-1)).toBe("?sort_by=description&sort_dir=asc"),
      );
      await waitFor(() => {
        const kinds = bodyRows(container).map((row) =>
          row.getAttribute("data-row-key")?.split(":")[0],
        );
        expect(kinds).toEqual(["folder", "folder", "project", "project", "project"]);
      });
    });

    it("глобальная выборка с фильтром: только GET /projects без folder_id, без строк папок и без «Удалить»", async () => {
      const user = userEvent.setup();
      const { container } = renderScreen(`/?folder=${A}`);
      await screen.findByText("Неделя 1");
      expect(screen.getAllByRole("button", { name: "Удалить из этой папки" })).toHaveLength(2);

      await user.click(screen.getByRole("button", { name: "Глобальная фильтрация" }));
      const foldersBefore = searchOf("GET", "/folders").length;
      await user.click(screen.getByRole("button", { name: "Фильтр по наименованию" }));
      await user.type(await screen.findByLabelText("Поиск по наименованию"), "Проект");

      await waitFor(
        () =>
          expect(searchOf("GET", "/projects").at(-1)).toBe(
            `?name=${encodeURIComponent("Проект")}`,
          ),
        { timeout: 1500 },
      );
      await waitFor(() => expect(screen.queryByText("Неделя 1")).not.toBeInTheDocument());
      expect(searchOf("GET", "/folders")).toHaveLength(foldersBefore);
      expect(bodyRows(container).every((row) => row.getAttribute("draggable") === "false")).toBe(true);
      expect(screen.queryByRole("button", { name: "Удалить из этой папки" })).not.toBeInTheDocument();
      expect(within(screen.getByRole("navigation", { name: "Путь к папке" })).getByText("Уроки")).toBeInTheDocument();
    });

    it("«Сбросить» в папке перезапрашивает уровень без фильтров и не меняет режим", async () => {
      const user = userEvent.setup();
      renderScreen(`/?folder=${A}`);
      await screen.findByText("Неделя 1");

      const toggle = screen.getByRole("button", { name: "Глобальная фильтрация" });
      await user.click(toggle);
      await user.click(screen.getByRole("button", { name: "Сортировать по наименованию" }));
      await waitFor(() =>
        expect(searchOf("GET", "/folders").at(-1)).toBe(
          `?parent_id=${A}&sort_by=name&sort_dir=asc`,
        ),
      );
      expect(searchOf("GET", "/projects").at(-1)).toBe(
        `?folder_id=${A}&sort_by=name&sort_dir=asc`,
      );

      await user.click(screen.getByRole("button", { name: /Сбросить/ }));
      await waitFor(() => expect(searchOf("GET", "/folders").at(-1)).toBe(`?parent_id=${A}`));
      expect(searchOf("GET", "/projects").at(-1)).toBe(`?folder_id=${A}`);
      expect(toggle).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByRole("button", { name: /Сбросить/ })).toBeDisabled();
    });

    it("«Сбросить» в корне перезапрашивает без parent_id и folder_id", async () => {
      const user = userEvent.setup();
      renderScreen();
      await screen.findByText("Уроки");

      await user.click(screen.getByRole("button", { name: "Сортировать по описанию" }));
      await waitFor(() =>
        expect(searchOf("GET", "/folders").at(-1)).toBe("?sort_by=description&sort_dir=asc"),
      );
      await user.click(screen.getByRole("button", { name: /Сбросить/ }));
      await waitFor(() => expect(searchOf("GET", "/folders").at(-1)).toBe(""));
      expect(searchOf("GET", "/projects").at(-1)).toBe("");
      expect(screen.getByRole("button", { name: "Глобальная фильтрация" })).toHaveAttribute(
        "aria-pressed",
        "false",
      );
    });
  });

  describe("форма папки", () => {
    it("создаёт папку в текущей папке и перезагружает списки", async () => {
      const user = userEvent.setup();
      renderScreen(`/?folder=${A}`);
      await screen.findByText("Неделя 1");
      const foldersBefore = searchOf("GET", "/folders").length;

      await user.click(screen.getByRole("button", { name: "Создать папку" }));
      const dialog = await screen.findByRole("dialog");
      await user.type(within(dialog).getByLabelText("Наименование"), "  Неделя 2 ");
      await user.type(within(dialog).getByLabelText("Описание"), "Вторая");
      await user.click(within(dialog).getByRole("button", { name: "Создать" }));

      await waitFor(() =>
        expect(seen.find((item) => item.method === "POST" && item.path === "/folders")?.body).toEqual({
          name: "Неделя 2",
          description: "Вторая",
          parent_id: A,
        }),
      );
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(await screen.findByText("Папка «Неделя 2» создана")).toBeInTheDocument();
      expect(searchOf("GET", "/folders").length).toBeGreaterThan(foldersBefore);
    });

    it("не отправляет запрос при пустом и слишком длинном наименовании", async () => {
      const user = userEvent.setup();
      renderScreen();
      await screen.findByText("Уроки");

      await user.click(screen.getByRole("button", { name: "Создать папку" }));
      const dialog = await screen.findByRole("dialog");
      const nameInput = within(dialog).getByLabelText("Наименование");
      await user.type(nameInput, "   ");
      await user.click(within(dialog).getByRole("button", { name: "Создать" }));
      expect(await within(dialog).findByText("Введите наименование папки")).toBeInTheDocument();

      await user.clear(nameInput);
      await user.click(nameInput);
      await user.paste("я".repeat(101));
      await user.click(within(dialog).getByRole("button", { name: "Создать" }));
      expect(
        await within(dialog).findByText("Наименование — не более 100 символов"),
      ).toBeInTheDocument();
      expect(seen.some((item) => item.method === "POST")).toBe(false);
    });

    it("при 400 оставляет окно открытым с введёнными данными и показывает detail", async () => {
      server.use(
        http.post(`${BASE}/folders`, () =>
          HttpResponse.json({ detail: "Папка «Уроки» уже есть" }, { status: 400 }),
        ),
      );
      const user = userEvent.setup();
      renderScreen();
      await screen.findByText("Архив");

      await user.click(screen.getByRole("button", { name: "Создать папку" }));
      const dialog = await screen.findByRole("dialog");
      await user.type(within(dialog).getByLabelText("Наименование"), "уроки");
      await user.click(within(dialog).getByRole("button", { name: "Создать" }));

      expect(await within(dialog).findByRole("alert")).toHaveTextContent("Папка «Уроки» уже есть");
      expect(within(dialog).getByLabelText("Наименование")).toHaveValue("уроки");
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });

    it("переименование открывает форму с текущими данными и отправляет POST /folders/{id}", async () => {
      const user = userEvent.setup();
      renderScreen();
      await screen.findByText("Уроки");

      await user.click(within(rowOf("Уроки")).getByRole("button", { name: "Переименовать" }));
      const dialog = await screen.findByRole("dialog");
      const nameInput = within(dialog).getByLabelText("Наименование");
      expect(nameInput).toHaveValue("Уроки");
      expect(within(dialog).getByLabelText("Описание")).toHaveValue("Все уроки");
      expect(screen.queryByText("Неделя 1")).not.toBeInTheDocument();
      expect(getTestUrl()).toBe("/");

      await user.clear(nameInput);
      await user.type(nameInput, "Занятия");
      await user.click(within(dialog).getByRole("button", { name: "Сохранить" }));
      await waitFor(() =>
        expect(seen.find((item) => item.path === `/folders/${A}` && item.method === "POST")?.body).toEqual({
          name: "Занятия",
          description: "Все уроки",
        }),
      );
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    });
  });

  describe("удаление", () => {
    it("удаление папки в корне: текст окна, отмена без запроса, подтверждение отправляет батч", async () => {
      const user = userEvent.setup();
      renderScreen();
      await screen.findByText("Уроки");

      await user.click(within(rowOf("Уроки")).getByRole("button", { name: "Удалить" }));
      let dialog = await screen.findByRole("dialog");
      expect(dialog).toHaveTextContent("Вложенные папки «Уроки» переместятся в «Проекты»");
      expect(dialog).toHaveTextContent("останутся в корне «Проекты»");
      expect(dialog).toHaveTextContent("Файлы проектов не удаляются");
      await user.click(within(dialog).getByRole("button", { name: "Отмена" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(actionBodies()).toEqual([]);

      await user.click(within(rowOf("Уроки")).getByRole("button", { name: "Удалить" }));
      dialog = await screen.findByRole("dialog");
      const foldersBefore = searchOf("GET", "/folders").length;
      await user.click(within(dialog).getByRole("button", { name: "Удалить" }));
      await waitFor(() =>
        expect(actionBodies()).toEqual([
          {
            source_folder_id: null,
            folders: { action: "delete", source_ids: [A], target_id: null },
          },
        ]),
      );
      expect(await screen.findByText("Папка «Уроки» удалена")).toBeInTheDocument();
      await waitFor(() => expect(searchOf("GET", "/folders").length).toBeGreaterThan(foldersBefore));
    });

    it("удаление папки внутри папки называет родительский уровень", async () => {
      const user = userEvent.setup();
      renderScreen(`/?folder=${A}`);
      await screen.findByText("Неделя 1");

      await user.click(within(rowOf("Неделя 1")).getByRole("button", { name: "Удалить" }));
      const dialog = await screen.findByRole("dialog");
      expect(dialog).toHaveTextContent("Вложенные папки «Неделя 1» переместятся в «Уроки»");
      expect(dialog).toHaveTextContent("проекты папки будут перенесены в «Уроки»");
    });

    it("удаление проекта из папки: подсказка, клик не открывает Drawer, отмена и подтверждение", async () => {
      const user = userEvent.setup();
      renderScreen(`/?folder=${A}`);
      await screen.findByRole("link", { name: "Проект Альфа" });

      const button = within(rowOf("Проект Альфа")).getByRole("button", {
        name: "Удалить из этой папки",
      });
      expect(button).toHaveClass("ant-btn-dangerous");
      await user.hover(button);
      expect(await screen.findByRole("tooltip")).toHaveTextContent("Удалить из этой папки");

      await user.click(button);
      let dialog = await screen.findByRole("dialog");
      expect(dialog).toHaveTextContent("Он останется в корне «Проекты»");
      expect(seen.some((item) => item.path === "/projects/alpha")).toBe(false);
      await user.click(within(dialog).getByRole("button", { name: "Отмена" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(actionBodies()).toEqual([]);

      await user.click(button);
      dialog = await screen.findByRole("dialog");
      await user.click(within(dialog).getByRole("button", { name: "Удалить" }));
      await waitFor(() =>
        expect(actionBodies()).toEqual([
          {
            source_folder_id: A,
            projects: { action: "delete", source_ids: ["alpha"], target_id: null },
          },
        ]),
      );
    });

    it("в корне у проектов нет кнопки «Удалить»", async () => {
      renderScreen();
      await screen.findByRole("link", { name: "Проект Альфа" });
      await screen.findByText("Уроки");
      expect(screen.queryByRole("button", { name: "Удалить из этой папки" })).not.toBeInTheDocument();
      expect(screen.getAllByRole("button", { name: "Удалить" })).toHaveLength(2);
    });

    it("при 400 показывает detail и не перезагружает строки", async () => {
      server.use(
        http.post(`${BASE}/folders/actions`, () =>
          HttpResponse.json({ detail: "Имя занято в цели" }, { status: 400 }),
        ),
      );
      const user = userEvent.setup();
      renderScreen();
      await screen.findByText("Уроки");
      const foldersBefore = searchOf("GET", "/folders").length;

      await user.click(within(rowOf("Уроки")).getByRole("button", { name: "Удалить" }));
      const dialog = await screen.findByRole("dialog");
      await user.click(within(dialog).getByRole("button", { name: "Удалить" }));

      expect(await screen.findByText("Имя занято в цели")).toBeInTheDocument();
      expect(screen.getByText("Уроки")).toBeInTheDocument();
      expect(searchOf("GET", "/folders")).toHaveLength(foldersBefore);
    });
  });

  describe("перетаскивание", () => {
    it("перетаскивание проекта: остальные проекты серые, папки — цели, крошка корня не цель", async () => {
      renderScreen(`/?folder=${A}`);
      await screen.findByText("Неделя 1");
      const alphaRow = rowOf("Проект Альфа");
      const betaRow = rowOf("Проект Бета");
      const folderRow = rowOf("Неделя 1");
      expect(alphaRow).toHaveAttribute("draggable", "true");

      fireEvent.dragStart(alphaRow);
      expect(alphaRow).toHaveClass("projects-row--dragging");
      expect(alphaRow).not.toHaveClass("projects-row--unavailable");
      expect(betaRow).toHaveClass("projects-row--unavailable");
      expect(folderRow).not.toHaveClass("projects-row--unavailable");

      fireEvent.dragEnter(folderRow);
      expect(folderRow).toHaveClass("projects-row--drop-target");
      fireEvent.dragLeave(folderRow);
      expect(folderRow).not.toHaveClass("projects-row--drop-target");

      const rootCrumb = screen.getByTestId("crumb:root");
      fireEvent.dragEnter(rootCrumb);
      expect(fireEvent.dragOver(rootCrumb)).toBe(true);
      expect(rootCrumb).not.toHaveClass("projects-crumb--drop-target");
      fireEvent.drop(rootCrumb);
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

      fireEvent.dragStart(alphaRow);
      fireEvent.dragEnter(folderRow);
      expect(fireEvent.dragOver(folderRow)).toBe(false);
      fireEvent.dragEnd(alphaRow);
      expect(betaRow).not.toHaveClass("projects-row--unavailable");
      expect(folderRow).not.toHaveClass("projects-row--drop-target");

      fireEvent.dragStart(alphaRow);
      fireEvent.keyDown(window, { key: "Escape" });
      expect(betaRow).not.toHaveClass("projects-row--unavailable");
      expect(actionBodies()).toEqual([]);
    });

    it("перетаскиваемая папка не цель сама себе, крошка предка подсвечивается", async () => {
      renderScreen(`/?folder=${B}`);
      await screen.findByText("Понедельник");
      const folderRow = rowOf("Понедельник");

      fireEvent.dragStart(folderRow);
      fireEvent.dragEnter(folderRow);
      expect(folderRow).not.toHaveClass("projects-row--drop-target");
      expect(rowOf("Проект Гамма")).toHaveClass("projects-row--unavailable");

      const ancestorCrumb = screen.getByTestId(`crumb:${A}`);
      fireEvent.dragEnter(ancestorCrumb);
      expect(ancestorCrumb).toHaveClass("projects-crumb--drop-target");
      fireEvent.dragLeave(ancestorCrumb);
      expect(ancestorCrumb).not.toHaveClass("projects-crumb--drop-target");

      const currentCrumb = screen.getByTestId(`crumb:${B}`);
      fireEvent.dragEnter(currentCrumb);
      expect(currentCrumb).not.toHaveClass("projects-crumb--drop-target");
      fireEvent.dragEnd(folderRow);
    });

    it("копирование проекта из корня: окно выбора, «Переместить» неактивна с пояснением", async () => {
      const user = userEvent.setup();
      renderScreen();
      await screen.findByText("Уроки");

      fireEvent.dragStart(rowOf("Проект Альфа"));
      fireEvent.dragEnter(rowOf("Уроки"));
      fireEvent.drop(rowOf("Уроки"));

      let dialog = await screen.findByRole("dialog");
      expect(within(dialog).getByRole("button", { name: "Переместить" })).toBeDisabled();
      expect(within(dialog).getByTestId("move-from-root-hint")).toHaveTextContent(
        "Из корня проект можно только скопировать",
      );
      await user.click(within(dialog).getByRole("button", { name: "Отмена" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(actionBodies()).toEqual([]);

      fireEvent.dragStart(rowOf("Проект Альфа"));
      fireEvent.drop(rowOf("Уроки"));
      dialog = await screen.findByRole("dialog");
      const projectsBefore = searchOf("GET", "/projects").length;
      await user.click(within(dialog).getByRole("button", { name: "Скопировать" }));
      await waitFor(() =>
        expect(actionBodies()).toEqual([
          {
            source_folder_id: null,
            projects: { action: "copy", source_ids: ["alpha"], target_id: A },
          },
        ]),
      );
      expect(await screen.findByText("Проект «Проект Альфа» скопирован в «Уроки»")).toBeInTheDocument();
      await waitFor(() => expect(searchOf("GET", "/projects").length).toBeGreaterThan(projectsBefore));
      expect(screen.getByRole("link", { name: "Проект Альфа" })).toBeInTheDocument();
    });

    it("перемещение проекта между папками отправляет move", async () => {
      const user = userEvent.setup();
      renderScreen(`/?folder=${A}`);
      await screen.findByText("Неделя 1");

      fireEvent.dragStart(rowOf("Проект Бета"));
      fireEvent.drop(rowOf("Неделя 1"));
      const dialog = await screen.findByRole("dialog");
      expect(within(dialog).queryByTestId("move-from-root-hint")).not.toBeInTheDocument();
      await user.click(within(dialog).getByRole("button", { name: "Переместить" }));
      await waitFor(() =>
        expect(actionBodies()).toEqual([
          {
            source_folder_id: A,
            projects: { action: "move", source_ids: ["beta"], target_id: B },
          },
        ]),
      );
    });

    it("папка, отпущенная на крошку «Проекты», сразу перемещается в корень", async () => {
      renderScreen(`/?folder=${A}`);
      await screen.findByText("Неделя 1");

      fireEvent.dragStart(rowOf("Неделя 1"));
      const rootCrumb = screen.getByTestId("crumb:root");
      fireEvent.dragEnter(rootCrumb);
      expect(rootCrumb).toHaveClass("projects-crumb--drop-target");
      fireEvent.drop(rootCrumb);

      await waitFor(() =>
        expect(actionBodies()).toEqual([
          {
            source_folder_id: A,
            folders: { action: "move", source_ids: [B], target_id: null },
          },
        ]),
      );
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(await screen.findByText("Папка «Неделя 1» перемещена в «Проекты»")).toBeInTheDocument();
    });

    it("во время выполнения действия перетаскивание отключено", async () => {
      let release: () => void = () => {};
      server.use(
        http.post(`${BASE}/folders/actions`, async ({ request }) => {
          seen.push({ method: "POST", path: "/folders/actions", search: "", body: await request.json() });
          await new Promise<void>((resolve) => {
            release = resolve;
          });
          return HttpResponse.json({ status: "ok" });
        }),
      );
      renderScreen();
      await screen.findByText("Уроки");

      fireEvent.dragStart(rowOf("Архив"));
      fireEvent.drop(rowOf("Уроки"));
      await waitFor(() => expect(actionBodies()).toHaveLength(1));
      await waitFor(() => expect(rowOf("Проект Альфа")).toHaveAttribute("draggable", "false"));

      act(() => release());
      await waitFor(() => expect(rowOf("Проект Альфа")).toHaveAttribute("draggable", "true"));
    });
  });
});
