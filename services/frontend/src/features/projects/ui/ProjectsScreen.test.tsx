import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppProviders } from "@/app/AppProviders";
import { server } from "@/test/msw";
import { ProjectsScreen } from "./ProjectsScreen";

const BASE = "http://api.test";

const PROJECTS = [
  {
    project_name: "alpha",
    presentation_url: "http://127.0.0.1:8480/alpha/",
    name: "Проект Альфа",
    description: "Описание Альфы",
    created_at: "2026-12-01T10:00:00Z",
    updated_at: "2026-12-02T10:00:00Z",
  },
  {
    project_name: "beta",
    presentation_url: "http://127.0.0.1:8480/beta/",
    name: "Проект Бета",
    description: "",
    created_at: "2026-12-03T10:00:00Z",
    updated_at: "2026-12-03T10:00:00Z",
  },
];

const ALPHA_DETAIL = {
  ...PROJECTS[0],
  language: "ru",
  meta: { slides: 12 },
  changes: [
    {
      dt: "2026-12-02T10:00:00Z",
      description: "Второе изменение (первым в массиве)",
      author: "igor",
    },
    {
      dt: "2026-12-01T10:00:00Z",
      description: "Первое изменение (вторым в массиве)",
    },
  ],
};

function renderScreen() {
  return render(
    <AppProviders>
      <ProjectsScreen />
    </AppProviders>,
  );
}

describe("ProjectsScreen", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = BASE;
    server.use(
      http.get(`${BASE}/projects`, () => HttpResponse.json(PROJECTS)),
      http.get(`${BASE}/projects/alpha`, () => HttpResponse.json(ALPHA_DETAIL)),
      http.get(`${BASE}/projects/beta`, () =>
        HttpResponse.json({ ...PROJECTS[1], changes: [] }),
      ),
      http.get(`${BASE}/projects/alpha/accesses`, () => HttpResponse.json([])),
      http.post(`${BASE}/projects/alpha/teacher-entry`, () =>
        HttpResponse.json({
          url: "http://127.0.0.1:8480/_auth/teacher?ticket=t1",
        }),
      ),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.NEXT_PUBLIC_API_BASE_URL;
  });

  it("рендерит 3 колонки, пустое описание как «—» и не содержит сортировок/фильтров/пагинации", async () => {
    const { container } = renderScreen();

    expect(
      await screen.findByRole("link", { name: "Проект Альфа" }),
    ).toBeInTheDocument();

    const headers = screen.getAllByRole("columnheader");
    expect(headers.map((h) => h.textContent?.trim())).toEqual([
      "Наименование",
      "Описание",
      "Действия",
    ]);

    expect(screen.getByText("Описание Альфы")).toBeInTheDocument();
    const betaRow = screen.getByRole("link", { name: "Проект Бета" }).closest("tr");
    expect(betaRow).not.toBeNull();
    expect(within(betaRow!).getByText("—")).toBeInTheDocument();

    expect(container.querySelector(".ant-table-column-sorters")).toBeNull();
    expect(container.querySelector(".ant-table-filter-trigger")).toBeNull();
    expect(container.querySelector(".ant-pagination")).toBeNull();
  });

  it("показывает кнопки «Доступы» (default) и «Поделиться» (primary) с tooltip при наведении", async () => {
    const user = userEvent.setup();
    renderScreen();

    const accessButtons = await screen.findAllByRole("button", {
      name: "Доступы",
    });
    const shareButtons = screen.getAllByRole("button", { name: "Поделиться" });

    expect(accessButtons[0]).toBeEnabled();
    expect(accessButtons[0]).toHaveClass("ant-btn-default");
    expect(shareButtons[0]).toBeEnabled();
    expect(shareButtons[0]).toHaveClass("ant-btn-primary");

    await user.hover(accessButtons[0]!);
    expect(
      await screen.findByRole("tooltip", {}, { timeout: 3000 }),
    ).toHaveTextContent("Доступы");
    await user.unhover(accessButtons[0]!);

    await user.hover(shareButtons[0]!);
    await waitFor(() => {
      const tooltips = screen.getAllByRole("tooltip");
      expect(tooltips.some((t) => t.textContent?.includes("Поделиться"))).toBe(
        true,
      );
    });
  });

  it("открывает презентацию через teacher-entry по обычному клику и сохраняет чистый href", async () => {
    const user = userEvent.setup();
    const popup = {
      opener: window,
      location: { href: "about:blank" },
      close: vi.fn(),
    } as unknown as Window;
    const openSpy = vi.spyOn(window, "open").mockReturnValue(popup);

    renderScreen();
    const link = await screen.findByRole("link", { name: "Проект Альфа" });
    expect(link).toHaveAttribute("href", "http://127.0.0.1:8480/alpha/");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");

    await user.click(link);
    expect(openSpy).toHaveBeenCalledWith("about:blank", "_blank");
    expect(popup.opener).toBeNull();
    await waitFor(() => {
      expect(popup.location.href).toBe(
        "http://127.0.0.1:8480/_auth/teacher?ticket=t1",
      );
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("закрывает пустую вкладку при ошибке teacher-entry и предупреждает при блокировке popup", async () => {
    const user = userEvent.setup();
    const popup = {
      opener: window,
      location: { href: "about:blank" },
      close: vi.fn(),
    } as unknown as Window;
    vi.spyOn(window, "open").mockReturnValueOnce(popup).mockReturnValueOnce(null);
    server.use(
      http.post(`${BASE}/projects/alpha/teacher-entry`, () =>
        HttpResponse.json({ detail: "Ошибка входа" }, { status: 500 }),
      ),
    );

    renderScreen();
    const link = await screen.findByRole("link", { name: "Проект Альфа" });
    await user.click(link);
    await waitFor(() => expect(popup.close).toHaveBeenCalledTimes(1));

    await user.click(link);
    expect(
      await screen.findByText(/Разрешите всплывающие окна/),
    ).toBeInTheDocument();
  });

  it("открывает Drawer «Доступы» и модальное окно «Поделиться»; Drawer-ы взаимоисключающие", async () => {
    const user = userEvent.setup();
    renderScreen();

    await user.click(await screen.findByText("Описание Альфы"));
    expect(await screen.findByRole("dialog")).toHaveTextContent("Проект Альфа");

    const accessBtn = screen.getAllByRole("button", { name: "Доступы" })[0]!;
    await user.click(accessBtn);
    await waitFor(() => {
      const dialogs = screen.getAllByRole("dialog");
      expect(dialogs).toHaveLength(1);
      expect(dialogs[0]).toHaveTextContent("Доступы: Проект Альфа");
    });

    const shareBtn = screen.getAllByRole("button", { name: "Поделиться" })[0]!;
    await user.click(shareBtn);
    expect(
      await screen.findByText("Поделиться: Проект Альфа"),
    ).toBeInTheDocument();
  });

  it("открывает Drawer шириной 50% справа по клику на строку, выводит все поля и закрывается", async () => {
    const user = userEvent.setup();
    let releaseDetail!: () => void;
    server.use(
      http.get(`${BASE}/projects/alpha`, async () => {
        await new Promise<void>((resolve) => {
          releaseDetail = resolve;
        });
        return HttpResponse.json(ALPHA_DETAIL);
      }),
    );
    renderScreen();

    const descCell = await screen.findByText("Описание Альфы");
    await user.click(descCell);

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByTestId("project-detail-loading")).toBeInTheDocument();
    releaseDetail();
    expect(dialog).toBeInTheDocument();
    const drawerRoot = dialog.closest(".ant-drawer");
    expect(drawerRoot).toHaveClass("ant-drawer-right");
    const wrapper = dialog.closest(".ant-drawer-content-wrapper") ?? dialog;
    expect(getComputedStyle(wrapper).width).toBe("50%");

    expect(await within(dialog).findByText("alpha")).toBeInTheDocument();
    expect(within(dialog).getAllByText("2026-12-01T10:00:00Z").length).toBeGreaterThanOrEqual(1);
    expect(within(dialog).getAllByText("2026-12-02T10:00:00Z").length).toBeGreaterThanOrEqual(1);
    expect(within(dialog).getByText("Дополнительные поля")).toBeInTheDocument();
    expect(within(dialog).getByText("language")).toBeInTheDocument();
    expect(within(dialog).getByText("ru")).toBeInTheDocument();
    expect(within(dialog).getByText(/"slides": 12/)).toBeInTheDocument();

    const firstChange = within(dialog).getByTestId("project-change-0");
    const secondChange = within(dialog).getByTestId("project-change-1");
    expect(firstChange).toHaveTextContent("Второе изменение (первым в массиве)");
    expect(firstChange).toHaveTextContent("igor");
    expect(secondChange).toHaveTextContent("Первое изменение (вторым в массиве)");

    await user.click(within(dialog).getByRole("button", { name: "Закрыть" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("показывает пустую историю изменений для проекта с changes: []", async () => {
    const user = userEvent.setup();
    renderScreen();

    const betaLink = await screen.findByRole("link", { name: "Проект Бета" });
    const betaRow = betaLink.closest("tr")!;
    await user.click(within(betaRow).getByText("—"));

    const dialog = await screen.findByRole("dialog");
    expect(
      await within(dialog).findByText("История изменений пуста"),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByText("Дополнительные поля"),
    ).not.toBeInTheDocument();
  });

  it("показывает русскоязычное пустое состояние при пустом списке проектов", async () => {
    server.use(http.get(`${BASE}/projects`, () => HttpResponse.json([])));
    renderScreen();

    expect(
      await screen.findByText("Нет данных", {
        selector: ".ant-empty-description",
      }),
    ).toBeInTheDocument();
  });

  it("показывает ошибку списка и Drawer с кнопкой «Повторить»", async () => {
    const user = userEvent.setup();
    let listAttempts = 0;
    let detailAttempts = 0;

    server.use(
      http.get(`${BASE}/projects`, () => {
        listAttempts += 1;
        if (listAttempts === 1) {
          return HttpResponse.json(
            { detail: "Список недоступен" },
            { status: 500 },
          );
        }
        return HttpResponse.json(PROJECTS);
      }),
      http.get(`${BASE}/projects/alpha`, () => {
        detailAttempts += 1;
        if (detailAttempts === 1) {
          return HttpResponse.json(
            { detail: "Карточка недоступна" },
            { status: 404 },
          );
        }
        return HttpResponse.json(ALPHA_DETAIL);
      }),
    );

    renderScreen();

    const listAlert = await screen.findByRole("alert");
    expect(listAlert).toHaveTextContent("Список недоступен");
    await user.click(within(listAlert).getByRole("button", { name: "Повторить" }));

    const descCell = await screen.findByText("Описание Альфы");
    await user.click(descCell);

    const dialog = await screen.findByRole("dialog");
    const detailAlert = await within(dialog).findByRole("alert");
    expect(detailAlert).toHaveTextContent("Карточка недоступна");
    await user.click(
      within(detailAlert).getByRole("button", { name: "Повторить" }),
    );

    expect(await within(dialog).findByText("alpha")).toBeInTheDocument();
  });
});
