import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfigProvider } from "antd";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AppProviders } from "@/app/AppProviders";
import { server } from "@/test/msw";
import { StudentsScreen } from "./StudentsScreen";

const BASE = "http://api.test";
const IVANOV_ID = "11111111-1111-4111-8111-111111111111";
const PETROV_ID = "22222222-2222-4222-8222-222222222222";
const GROUP_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const GROUP_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const GROUP_C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const IVANOV = {
  id: IVANOV_ID,
  last_name: "Иванов",
  first_name: "Иван",
  middle_name: "Петрович",
  comment: "",
};
const PETROV = {
  id: PETROV_ID,
  last_name: "Петров",
  first_name: "Пётр",
  middle_name: "",
  comment: "",
};
const GROUPS = [
  { id: GROUP_A, name: "Группа А", comment: "" },
  { id: GROUP_B, name: "Группа Б", comment: "" },
  { id: GROUP_C, name: "Пустая", comment: "" },
];
const TREE = [
  { group_id: null, name: "Без группы", students: [PETROV] },
  { group_id: GROUP_A, name: "Группа А", students: [IVANOV] },
  { group_id: GROUP_B, name: "Группа Б", students: [IVANOV] },
  { group_id: GROUP_C, name: "Пустая", students: [] },
];

type RecordedRequest = { method: string; path: string; search: string; body: unknown };

let requests: RecordedRequest[] = [];
let treeResponse: Array<(typeof TREE)[number]> = TREE;

async function record(request: Request): Promise<void> {
  const url = new URL(request.url);
  const body = request.method === "POST" ? await request.json() : null;
  requests.push({ method: request.method, path: url.pathname, search: url.search, body });
}

function treeSearches(): string[] {
  return requests
    .filter((r) => r.method === "GET" && r.path === "/students/tree")
    .map((r) => r.search);
}

function mutations(): RecordedRequest[] {
  return requests.filter((r) => r.method !== "GET");
}

function renderScreen() {
  return render(
    <ConfigProvider theme={{ token: { motion: false } }}>
      <AppProviders>
        <StudentsScreen />
      </AppProviders>
    </ConfigProvider>,
  );
}

function bodyRows(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(".ant-table-tbody tr[data-row-key]"),
  );
}

async function findConfirm(title: string): Promise<HTMLElement> {
  return waitFor(() => {
    const node = document.querySelector<HTMLElement>(".ant-modal-confirm");
    expect(node).toHaveTextContent(title);
    return node as HTMLElement;
  });
}

/**
 * `Spin` таблицы antd снимает `spinning` в эффекте уже после коммита строк: до этого
 * контейнер строк имеет `pointer-events: none`, и клик `user-event` по строке падает.
 */
async function waitTreeLoaded() {
  await screen.findByText("Без группы");
  await waitFor(() => expect(document.querySelector(".ant-spin-spinning")).toBeNull());
}

describe("StudentsScreen", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = BASE;
    requests = [];
    treeResponse = TREE;
    server.use(
      http.get(`${BASE}/students/tree`, async ({ request }) => {
        await record(request);
        return HttpResponse.json(treeResponse);
      }),
      http.get(`${BASE}/students`, async ({ request }) => {
        await record(request);
        return HttpResponse.json([IVANOV, PETROV]);
      }),
      http.get(`${BASE}/students/:studentId`, async ({ request }) => {
        await record(request);
        return HttpResponse.json({ ...IVANOV, group_ids: [GROUP_A, GROUP_B] });
      }),
      http.post(`${BASE}/students`, async ({ request }) => {
        await record(request);
        return HttpResponse.json({ ...PETROV, group_ids: [] });
      }),
      http.post(`${BASE}/students/:studentId`, async ({ request }) => {
        await record(request);
        return HttpResponse.json({ ...IVANOV, group_ids: [GROUP_A] });
      }),
      http.delete(`${BASE}/students/:studentId`, async ({ request }) => {
        await record(request);
        return HttpResponse.json({ status: "ok" });
      }),
      http.get(`${BASE}/student-groups`, async ({ request }) => {
        await record(request);
        return HttpResponse.json(GROUPS);
      }),
      http.get(`${BASE}/student-groups/:groupId`, async ({ request }) => {
        await record(request);
        return HttpResponse.json({ ...GROUPS[0], student_ids: [IVANOV_ID] });
      }),
      http.post(`${BASE}/student-groups`, async ({ request }) => {
        await record(request);
        return HttpResponse.json({ ...GROUPS[2], student_ids: [] });
      }),
      http.post(`${BASE}/student-groups/:groupId`, async ({ request }) => {
        await record(request);
        return HttpResponse.json({ ...GROUPS[0], name: "Группа А1", student_ids: [] });
      }),
      http.delete(`${BASE}/student-groups/:groupId`, async ({ request }) => {
        await record(request);
        return HttpResponse.json({ status: "ok" });
      }),
    );
  });

  afterEach(() => {
    delete process.env.NEXT_PUBLIC_API_BASE_URL;
  });

  describe("дерево", () => {
    it("выводит строки в порядке ответа, ученика под каждой группой, с отступом", async () => {
      const { container } = renderScreen();
      await waitTreeLoaded();

      expect(bodyRows(container).map((row) => row.getAttribute("data-row-key"))).toEqual([
        "group:ungrouped",
        `ungrouped:${PETROV_ID}`,
        `group:${GROUP_A}`,
        `${GROUP_A}:${IVANOV_ID}`,
        `group:${GROUP_B}`,
        `${GROUP_B}:${IVANOV_ID}`,
        `group:${GROUP_C}`,
      ]);
      expect(screen.getAllByText("Иванов Иван П.")).toHaveLength(2);
      const petrovCell = screen.getByText("Петров Пётр");
      expect(petrovCell).toHaveClass("students-cell--student");
      expect(petrovCell.closest("tr")!.querySelector(".students-group-name")).toBeNull();
      expect(
        bodyRows(container)
          .filter((row) => row.classList.contains("students-row--group"))
          .map((row) => row.textContent),
      ).toEqual(["Без группы (1)", "Группа А (1)", "Группа Б (1)", "Пустая (0)"]);
      expect(container.querySelector("thead")).toBeNull();
      expect(screen.queryByRole("columnheader")).not.toBeInTheDocument();
      expect(screen.queryByText("ФИО")).not.toBeInTheDocument();
      expect(screen.queryByText("Действия")).not.toBeInTheDocument();
      for (const row of bodyRows(container)) {
        expect(row.querySelector("button, a")).toBeNull();
      }
    });

    it("открывает модалки нажатием на строку и с клавиатуры", async () => {
      const user = userEvent.setup();
      const { container } = renderScreen();
      await waitTreeLoaded();

      const rows = bodyRows(container);
      const groupRow = rows.find((row) => row.dataset.rowKey === `group:${GROUP_A}`)!;
      const studentRow = rows.find((row) => row.dataset.rowKey === `ungrouped:${PETROV_ID}`)!;
      const ungroupedRow = rows.find((row) => row.dataset.rowKey === "group:ungrouped")!;
      for (const row of [groupRow, studentRow]) {
        expect(row).toHaveAttribute("role", "button");
        expect(row).toHaveAttribute("tabindex", "0");
        expect(row).toHaveClass("students-row--clickable");
      }
      expect(ungroupedRow).not.toHaveAttribute("role");
      expect(ungroupedRow).not.toHaveAttribute("tabindex");
      expect(ungroupedRow).not.toHaveClass("students-row--clickable");

      await user.click(studentRow.querySelector("td")!);
      await screen.findByRole("dialog", { name: "Ученик" });
      await user.click(screen.getByRole("button", { name: "Отмена" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      await user.click(groupRow.querySelector("td")!);
      await screen.findByRole("dialog", { name: "Группа" });
      await user.click(screen.getByRole("button", { name: "Отмена" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      groupRow.focus();
      await user.keyboard("{Enter}");
      await screen.findByRole("dialog", { name: "Группа" });
      await user.click(screen.getByRole("button", { name: "Отмена" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

      studentRow.focus();
      await user.keyboard(" ");
      await screen.findByRole("dialog", { name: "Ученик" });
    });

    it("показывает пустую «Без группы» с нулём и не открывает её", async () => {
      treeResponse = [{ group_id: null, name: "Без группы", students: [] }];
      const user = userEvent.setup();
      renderScreen();
      await waitTreeLoaded();

      expect(screen.getByTestId("students-group-count")).toHaveTextContent("(0)");
      expect(screen.queryByRole("button", { name: "Без группы" })).not.toBeInTheDocument();
      await user.click(screen.getByText("Без группы"));
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("ищет с задержкой, показывает «Ученики не найдены» и сбрасывает поиск", async () => {
      const user = userEvent.setup();
      renderScreen();
      await waitTreeLoaded();

      const reset = screen.getByRole("button", { name: /Сбросить/ });
      expect(reset).toBeDisabled();

      treeResponse = [];
      await user.type(screen.getByLabelText("Поиск по ФИО"), "иванов ив");
      expect(reset).toBeEnabled();
      await waitFor(() =>
        expect(treeSearches()).toEqual(["", `?${new URLSearchParams({ search: "иванов ив" })}`]),
      );
      expect(await screen.findByText("Ученики не найдены")).toBeInTheDocument();

      treeResponse = TREE;
      await user.click(reset);
      expect(screen.getByLabelText("Поиск по ФИО")).toHaveValue("");
      expect(reset).toBeDisabled();
      await waitFor(() => expect(treeSearches().at(-1)).toBe(""));
      await waitTreeLoaded();
    });

    it("показывает ошибку загрузки и перезапрашивает по «Повторить»", async () => {
      server.use(
        http.get(`${BASE}/students/tree`, () =>
          HttpResponse.json({ detail: "Сервис недоступен" }, { status: 503 }),
        ),
      );
      const user = userEvent.setup();
      renderScreen();

      await screen.findByText("Сервис недоступен");
      server.resetHandlers();
      server.use(http.get(`${BASE}/students/tree`, () => HttpResponse.json(TREE)));
      await user.click(screen.getByRole("button", { name: "Повторить" }));
      await waitTreeLoaded();
      expect(screen.queryByRole("button", { name: "Повторить" })).not.toBeInTheDocument();
    });
  });

  describe("модалка ученика", () => {
    it("создаёт ученика: проверка полей, POST /students и перезапрос дерева", async () => {
      const user = userEvent.setup();
      renderScreen();
      await waitTreeLoaded();

      await user.click(screen.getByRole("button", { name: "Добавить" }));
      await user.click(await screen.findByRole("menuitem", { name: "Ученик" }));
      const dialog = await screen.findByRole("dialog", { name: "Новый ученик" });
      await within(dialog).findByLabelText("Фамилия");
      expect(within(dialog).queryByRole("button", { name: "Удалить" })).not.toBeInTheDocument();

      await user.click(within(dialog).getByRole("button", { name: "Создать" }));
      expect(await within(dialog).findByText("Введите имя")).toBeInTheDocument();
      expect(within(dialog).queryByText("Введите фамилию")).not.toBeInTheDocument();

      fireEvent.change(within(dialog).getByLabelText("Отчество"), {
        target: { value: "О".repeat(101) },
      });
      await user.click(within(dialog).getByRole("button", { name: "Создать" }));
      expect(
        await within(dialog).findByText("Отчество — не более 100 символов"),
      ).toBeInTheDocument();
      expect(mutations()).toEqual([]);

      await user.clear(within(dialog).getByLabelText("Отчество"));
      await user.type(within(dialog).getByLabelText("Имя"), " Пётр ");
      await user.click(within(dialog).getByRole("button", { name: "Создать" }));

      await waitFor(() =>
        expect(screen.queryByRole("dialog", { name: "Новый ученик" })).not.toBeInTheDocument(),
      );
      expect(mutations()).toEqual([
        {
          method: "POST",
          path: "/students",
          search: "",
          body: {
            last_name: "",
            first_name: "Пётр",
            middle_name: "",
            comment: "",
            group_ids: [],
          },
        },
      ]);
      await waitFor(() => expect(treeSearches()).toHaveLength(2));
    });

    it("изменяет ученика: снятая группа не попадает в group_ids", async () => {
      const user = userEvent.setup();
      renderScreen();
      await waitTreeLoaded();

      await user.click(screen.getAllByText("Иванов Иван П.")[0]);
      const dialog = await screen.findByRole("dialog", { name: "Ученик" });
      expect(await within(dialog).findByLabelText("Фамилия")).toHaveValue("Иванов");
      expect(within(dialog).getByLabelText("Отчество")).toHaveValue("Петрович");
      expect(within(dialog).getByText("Группа Б")).toBeInTheDocument();
      expect(requests.some((r) => r.path === `/students/${IVANOV_ID}`)).toBe(true);

      const tagB = within(dialog).getByText("Группа Б").closest(".ant-select-selection-item");
      const removeB = tagB?.querySelector<HTMLElement>(".ant-select-selection-item-remove");
      expect(removeB).toBeTruthy();
      await user.click(removeB as HTMLElement);
      await user.click(within(dialog).getByRole("button", { name: "Сохранить" }));

      await waitFor(() =>
        expect(screen.queryByRole("dialog", { name: "Ученик" })).not.toBeInTheDocument(),
      );
      expect(mutations()).toEqual([
        {
          method: "POST",
          path: `/students/${IVANOV_ID}`,
          search: "",
          body: {
            last_name: "Иванов",
            first_name: "Иван",
            middle_name: "Петрович",
            comment: "",
            group_ids: [GROUP_A],
          },
        },
      ]);
      await waitFor(() => expect(treeSearches()).toHaveLength(2));
    });

    it("при 400 оставляет модалку открытой и показывает detail", async () => {
      server.use(
        http.post(`${BASE}/students/:studentId`, () =>
          HttpResponse.json({ detail: "Группа не найдена" }, { status: 400 }),
        ),
      );
      const user = userEvent.setup();
      renderScreen();
      await waitTreeLoaded();

      await user.click(screen.getByText("Петров Пётр"));
      const dialog = await screen.findByRole("dialog", { name: "Ученик" });
      await within(dialog).findByLabelText("Фамилия");
      await user.click(within(dialog).getByRole("button", { name: "Сохранить" }));

      expect(await within(dialog).findByText("Группа не найдена")).toBeInTheDocument();
      expect(screen.getByRole("dialog", { name: "Ученик" })).toBeInTheDocument();
    });

    it("удаляет ученика только после подтверждения", async () => {
      const user = userEvent.setup();
      renderScreen();
      await waitTreeLoaded();

      await user.click(screen.getAllByText("Иванов Иван П.")[0]);
      const dialog = await screen.findByRole("dialog", { name: "Ученик" });
      await within(dialog).findByLabelText("Фамилия");

      await user.click(within(dialog).getByRole("button", { name: "Удалить" }));
      const title = "Удалить ученика «Иванов Иван П.»?";
      let confirm = await findConfirm(title);
      expect(within(confirm).getByText("Он будет исключён из всех групп.")).toBeInTheDocument();
      await user.click(within(confirm).getByRole("button", { name: "Отмена" }));
      await waitFor(() =>
        expect(document.querySelector(".ant-modal-confirm")).not.toBeInTheDocument(),
      );
      expect(mutations()).toEqual([]);
      expect(screen.getByRole("dialog", { name: "Ученик" })).toBeInTheDocument();

      await user.click(within(dialog).getByRole("button", { name: "Удалить" }));
      confirm = await findConfirm(title);
      await user.click(within(confirm).getByRole("button", { name: "Удалить" }));

      await waitFor(() =>
        expect(screen.queryByRole("dialog", { name: "Ученик" })).not.toBeInTheDocument(),
      );
      expect(mutations()).toEqual([
        { method: "DELETE", path: `/students/${IVANOV_ID}`, search: "", body: null },
      ]);
      await waitFor(() => expect(treeSearches()).toHaveLength(2));
    });

    it("удалённый ученик: сообщение в модалке и перезапрос дерева при закрытии", async () => {
      server.use(
        http.get(`${BASE}/students/${PETROV_ID}`, () =>
          HttpResponse.json({ detail: "Ученик не найден" }, { status: 404 }),
        ),
      );
      const user = userEvent.setup();
      renderScreen();
      await waitTreeLoaded();

      await user.click(screen.getByText("Петров Пётр"));
      const dialog = await screen.findByRole("dialog", { name: "Ученик" });
      expect(await within(dialog).findByText("Ученик не найден")).toBeInTheDocument();
      const closeIcon = within(dialog)
        .getAllByRole("button", { name: "Закрыть" })
        .find((button) => button.classList.contains("ant-modal-close"));
      await user.click(closeIcon as HTMLElement);

      await waitFor(() =>
        expect(screen.queryByRole("dialog", { name: "Ученик" })).not.toBeInTheDocument(),
      );
      await waitFor(() => expect(treeSearches()).toHaveLength(2));
    });
  });

  describe("модалка группы", () => {
    it("создание группы загружает только учеников и не показывает «Удалить»", async () => {
      const user = userEvent.setup();
      renderScreen();
      await waitTreeLoaded();

      await user.click(screen.getByRole("button", { name: "Добавить" }));
      await user.click(await screen.findByRole("menuitem", { name: "Группа" }));
      const dialog = await screen.findByRole("dialog", { name: "Новая группа" });
      await within(dialog).findByText("В группе (0)");
      expect(within(dialog).getByText("Не в группе (2)")).toBeInTheDocument();
      expect(within(dialog).queryByRole("button", { name: "Удалить" })).not.toBeInTheDocument();
      expect(requests.some((r) => r.path.startsWith("/student-groups"))).toBe(false);

      await user.click(within(dialog).getByRole("button", { name: "Создать" }));
      expect(
        await within(dialog).findByText("Введите наименование группы"),
      ).toBeInTheDocument();
      await user.type(within(dialog).getByLabelText("Наименование"), "Пустая");
      await user.click(within(dialog).getByRole("button", { name: "Создать" }));

      await waitFor(() => expect(mutations()).toHaveLength(1));
      expect(mutations()[0]).toMatchObject({
        method: "POST",
        path: "/student-groups",
        body: { name: "Пустая", comment: "", student_ids: [] },
      });
    });

    it("переносит учеников кнопкой и перетаскиванием, фильтрует панели, сохраняет одним запросом", async () => {
      const user = userEvent.setup();
      renderScreen();
      await waitTreeLoaded();

      await user.click(screen.getByText("Группа А"));
      const dialog = await screen.findByRole("dialog", { name: "Группа" });
      expect(await within(dialog).findByLabelText("Наименование")).toHaveValue("Группа А");
      const inPanel = within(dialog).getByTestId("student-members-in");
      const outPanel = within(dialog).getByTestId("student-members-out");
      expect(within(inPanel).getByText("В группе (1)")).toBeInTheDocument();
      expect(within(outPanel).getByText("Не в группе (1)")).toBeInTheDocument();

      await user.click(
        within(outPanel).getByRole("button", { name: "Добавить в группу: Петров Пётр" }),
      );
      expect(within(inPanel).getByText("В группе (2)")).toBeInTheDocument();
      expect(within(outPanel).getByText("Не в группе (0)")).toBeInTheDocument();

      const ivanovItem = within(inPanel).getByText("Иванов Иван П.").closest("li");
      expect(ivanovItem).toHaveAttribute("draggable", "true");
      fireEvent.dragStart(ivanovItem as HTMLElement);
      expect(outPanel).toHaveClass("student-members__panel--drop-target");
      expect(inPanel).not.toHaveClass("student-members__panel--drop-target");
      fireEvent.dragOver(outPanel);
      fireEvent.drop(outPanel);
      expect(within(outPanel).getByText("Иванов Иван П.")).toBeInTheDocument();
      expect(within(inPanel).getByText("В группе (1)")).toBeInTheDocument();
      expect(outPanel).not.toHaveClass("student-members__panel--drop-target");

      await user.type(within(dialog).getByLabelText("Поиск в составе"), "петр");
      expect(within(inPanel).getByText("Петров Пётр")).toBeInTheDocument();
      expect(within(outPanel).getByText("Иванов Иван П.")).toBeInTheDocument();
      await user.clear(within(dialog).getByLabelText("Поиск в составе"));
      await user.type(within(dialog).getByLabelText("Поиск в составе"), "иванов ив");
      expect(within(inPanel).queryByText("Петров Пётр")).not.toBeInTheDocument();
      expect(within(inPanel).getByText("Нет учеников")).toBeInTheDocument();
      expect(within(inPanel).getByText("В группе (1)")).toBeInTheDocument();
      expect(mutations()).toEqual([]);

      const name = within(dialog).getByLabelText("Наименование");
      await user.clear(name);
      await user.type(name, "Группа А1");
      await user.click(within(dialog).getByRole("button", { name: "Сохранить" }));

      await waitFor(() =>
        expect(screen.queryByRole("dialog", { name: "Группа" })).not.toBeInTheDocument(),
      );
      expect(mutations()).toEqual([
        {
          method: "POST",
          path: `/student-groups/${GROUP_A}`,
          search: "",
          body: { name: "Группа А1", comment: "", student_ids: [PETROV_ID] },
        },
      ]);
      await waitFor(() => expect(treeSearches()).toHaveLength(2));
    });

    it("удаляет группу после подтверждения «Ученики останутся в базе»", async () => {
      const user = userEvent.setup();
      renderScreen();
      await waitTreeLoaded();

      await user.click(screen.getByText("Группа А"));
      const dialog = await screen.findByRole("dialog", { name: "Группа" });
      await within(dialog).findByLabelText("Наименование");
      await user.click(within(dialog).getByRole("button", { name: "Удалить" }));

      const confirm = await findConfirm("Удалить группу «Группа А»?");
      expect(within(confirm).getByText("Ученики останутся в базе.")).toBeInTheDocument();
      await user.click(within(confirm).getByRole("button", { name: "Удалить" }));

      await waitFor(() =>
        expect(screen.queryByRole("dialog", { name: "Группа" })).not.toBeInTheDocument(),
      );
      expect(mutations()).toEqual([
        { method: "DELETE", path: `/student-groups/${GROUP_A}`, search: "", body: null },
      ]);
      await waitFor(() => expect(treeSearches()).toHaveLength(2));
    });
  });
});
