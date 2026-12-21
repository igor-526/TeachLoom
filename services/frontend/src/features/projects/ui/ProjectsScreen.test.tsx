import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfigProvider } from "antd";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppProviders } from "@/app/AppProviders";
import { formatDateTime } from "@/lib/date";
import { server } from "@/test/msw";
import { setTestUrl } from "@/test/navigation";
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

const PROJECTS = [
  {
    project_name: "alpha",
    presentation_url: "http://127.0.0.1:8480/alpha/",
    language: "EN" as const,
    name: "Проект Альфа",
    description: "Описание Альфы",
    created_at: "2026-12-01T10:00:00Z",
    updated_at: "2026-12-02T10:00:00Z",
  },
  {
    project_name: "beta",
    presentation_url: "http://127.0.0.1:8480/beta/",
    language: "" as const,
    name: "Проект Бета",
    description: "",
    created_at: "2026-12-03T10:00:00Z",
    updated_at: "2026-12-03T10:00:00Z",
  },
];

const ALPHA_DETAIL = {
  ...PROJECTS[0],
  custom_note: "доп",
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
    setTestUrl("/");
    server.use(
      http.get(`${BASE}/folders`, () => HttpResponse.json([])),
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

  it("рендерит 4 колонки, пустое описание как «—», кнопку «Сбросить» disabled и без пагинации", async () => {
    const { container } = renderScreen();

    expect(
      await screen.findByRole("link", { name: "Проект Альфа" }),
    ).toBeInTheDocument();

    const headers = screen.getAllByRole("columnheader");
    expect(headers.map((h) => h.textContent?.trim())).toEqual([
      "Язык",
      "Наименование",
      "Описание",
      "Действия",
    ]);

    const actionsSlot = screen.getByTestId("projects-toolbar-actions");
    expect(actionsSlot).not.toHaveAttribute("aria-hidden");
    expect(
      within(actionsSlot).getByRole("button", { name: /Сбросить/ }),
    ).toBeDisabled();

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

  it("открывает окно «Статистика» из Drawer «Доступы» и закрывает его вместе с Drawer", async () => {
    const user = userEvent.setup();
    const requested: URL[] = [];
    server.use(
      http.get(`${BASE}/projects/alpha/access-sessions`, ({ request }) => {
        requested.push(new URL(request.url));
        return HttpResponse.json([]);
      }),
    );
    // В jsdom не наступает transitionend, и без отключения анимаций закрытый Modal остаётся видимым.
    render(
      <AppProviders>
        <ConfigProvider theme={{ token: { motion: false } }}>
          <ProjectsScreen />
        </ConfigProvider>
      </AppProviders>,
    );

    await screen.findByText("Описание Альфы");
    await user.click(screen.getAllByRole("button", { name: "Доступы" })[0]!);
    const drawer = await screen.findByRole("dialog");
    expect(drawer).toHaveTextContent("Доступы: Проект Альфа");
    expect(within(drawer).getByRole("button", { name: /Статистика/ })).toBeInTheDocument();

    await user.click(within(drawer).getByRole("button", { name: /Статистика/ }));
    expect(await screen.findByText("Статистика: Проект Альфа")).toBeInTheDocument();
    expect(
      await screen.findByText("За выбранный период посещений нет"),
    ).toBeInTheDocument();
    expect(requested).toHaveLength(1);
    expect(requested[0]!.searchParams.get("from")).toMatch(/Z$/);
    expect(requested[0]!.searchParams.get("to")).toMatch(/Z$/);

    const statistics = screen
      .getByText("Статистика: Проект Альфа")
      .closest(".ant-modal") as HTMLElement;
    await user.click(statistics.querySelector(".ant-modal-close") as HTMLElement);
    await waitFor(() => {
      const dialogs = screen.getAllByRole("dialog");
      expect(dialogs).toHaveLength(1);
      expect(dialogs[0]).toHaveTextContent("Доступы: Проект Альфа");
    });

    await user.click(within(drawer).getByRole("button", { name: /Статистика/ }));
    expect(await screen.findByText("Статистика: Проект Альфа")).toBeInTheDocument();
    await user.click(within(drawer).getByRole("button", { name: "Закрыть" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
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
    expect(within(dialog).getByText("Язык")).toBeInTheDocument();
    expect(within(dialog).getByText("Английский")).toBeInTheDocument();
    expect(
      within(dialog).getAllByText(formatDateTime("2026-12-01T10:00:00Z"))
        .length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      within(dialog).getAllByText(formatDateTime("2026-12-02T10:00:00Z"))
        .length,
    ).toBeGreaterThanOrEqual(1);
    expect(within(dialog).getByText("Дополнительные поля")).toBeInTheDocument();
    expect(within(dialog).queryByText("language")).not.toBeInTheDocument();
    expect(within(dialog).getByText("custom_note")).toBeInTheDocument();
    expect(within(dialog).getByText("доп")).toBeInTheDocument();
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
  it("поддерживает мультифильтр языка, одиночную сортировку, debounce текстовых фильтров и мгновенный сброс", async () => {
    const user = userEvent.setup();
    const seenUrls: string[] = [];
    server.use(
      http.get(`${BASE}/projects`, ({ request }) => {
        seenUrls.push(new URL(request.url).search);
        return HttpResponse.json(PROJECTS);
      }),
    );

    renderScreen();
    await screen.findByRole("link", { name: "Проект Альфа" });
    expect(seenUrls).toEqual([""]);

    // Мультифильтр языка: «Не определено» и «Английский».
    await user.click(screen.getByRole("button", { name: "Фильтр по языку" }));
    await user.click(await screen.findByRole("checkbox", { name: "Не определено" }));
    await user.click(screen.getByRole("checkbox", { name: "Английский" }));

    await waitFor(() => {
      expect(seenUrls[seenUrls.length - 1]).toBe("?language=&language=EN");
    });

    // Одиночная сортировка по наименованию ASC, затем переключение на описание ASC.
    await user.click(
      screen.getByRole("button", { name: "Сортировать по наименованию" }),
    );
    await waitFor(() => {
      expect(seenUrls[seenUrls.length - 1]).toBe(
        "?language=&language=EN&sort_by=name&sort_dir=asc",
      );
    });

    await user.click(
      screen.getByRole("button", { name: "Сортировать по описанию" }),
    );
    await waitFor(() => {
      expect(seenUrls[seenUrls.length - 1]).toBe(
        "?language=&language=EN&sort_by=description&sort_dir=asc",
      );
    });
    expect(
      screen.getByRole("button", { name: "Сортировать по наименованию" }),
    ).toHaveAttribute("data-state", "none");

    // Текстовый фильтр с debounce 300 мс.
    await user.click(
      screen.getByRole("button", { name: "Фильтр по наименованию" }),
    );
    const nameInput = await screen.findByLabelText("Поиск по наименованию");
    const countBeforeTyping = seenUrls.length;
    await user.type(nameInput, "альф");
    expect(seenUrls.length).toBe(countBeforeTyping);

    await waitFor(
      () => {
        expect(seenUrls[seenUrls.length - 1]).toContain("name=");
        expect(seenUrls[seenUrls.length - 1]).toContain(
          encodeURIComponent("альф"),
        );
      },
      { timeout: 1500 },
    );

    // Кнопка «Сбросить» очищает всё мгновенно без ожидания debounce.
    const resetBtn = screen.getByRole("button", { name: /Сбросить/ });
    expect(resetBtn).toBeEnabled();
    await user.click(resetBtn);
    await waitFor(() => {
      expect(seenUrls[seenUrls.length - 1]).toBe("");
      expect(resetBtn).toBeDisabled();
    });
  });

  it("обрезает наименование до 50 и описание до 90, показывает tooltip только при обрезке и для пустого языка", async () => {
    const user = userEvent.setup();
    const longName = "Н".repeat(55);
    const longDesc = "О".repeat(95);
    server.use(
      http.get(`${BASE}/projects`, () =>
        HttpResponse.json([
          {
            ...PROJECTS[0],
            project_name: "long_proj",
            language: "",
            name: longName,
            description: longDesc,
          },
          PROJECTS[0],
        ]),
      ),
    );

    renderScreen();
    const truncatedLink = await screen.findByRole("link", {
      name: `${"Н".repeat(47)}...`,
    });
    expect(truncatedLink.textContent?.length).toBe(50);

    await user.hover(truncatedLink);
    expect(
      await screen.findByRole("tooltip", {}, { timeout: 3000 }),
    ).toHaveTextContent(longName);
    await user.unhover(truncatedLink);

    const truncatedDesc = screen.getByText(`${"О".repeat(87)}...`);
    expect(truncatedDesc.textContent?.length).toBe(90);
    await user.hover(truncatedDesc);
    await waitFor(() => {
      expect(
        screen.getAllByRole("tooltip").some((t) => t.textContent === longDesc),
      ).toBe(true);
    });
    await user.unhover(truncatedDesc);

    // Пустой язык имеет ненулевой контейнер и tooltip «Не определено».
    const emptyLang = screen.getByTestId("project-language-long_proj");
    expect(emptyLang.textContent).toBe("");
    await user.hover(emptyLang);
    await waitFor(() => {
      expect(
        screen
          .getAllByRole("tooltip")
          .some((t) => t.textContent?.includes("Не определено")),
      ).toBe(true);
    });
  });

  it("сохраняет таблицу с шапкой и фильтрами смонтированной при HTTP 400", async () => {
    server.use(
      http.get(`${BASE}/projects`, () =>
        HttpResponse.json(
          { detail: "Некорректное регулярное выражение" },
          { status: 400 },
        ),
      ),
    );

    renderScreen();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Некорректное регулярное выражение",
    );
    expect(screen.getAllByRole("columnheader")).toHaveLength(4);
    expect(
      screen.getByRole("button", { name: "Фильтр по наименованию" }),
    ).toBeInTheDocument();
  });
});
