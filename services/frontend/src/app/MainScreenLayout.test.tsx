import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MainScreenLayout } from "./MainScreenLayout";

const navigation = vi.hoisted(() => ({ pathname: "/" }));

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
}));

function selectedMenuItems(): string[] {
  const nav = screen.getByRole("navigation", { name: "Главное меню" });
  return Array.from(nav.querySelectorAll(".ant-menu-item-selected")).map(
    (item) => item.textContent ?? "",
  );
}

describe("MainScreenLayout", () => {
  beforeEach(() => {
    navigation.pathname = "/";
  });

  it("сохраняет заголовок с логотипом при смене содержимого", () => {
    const { rerender } = render(<MainScreenLayout>Первая</MainScreenLayout>);
    const heading = screen.getByRole("heading", { name: "TeachLoom" });

    rerender(<MainScreenLayout>Вторая</MainScreenLayout>);
    expect(screen.getByRole("heading", { name: "TeachLoom" })).toBe(heading);
    expect(screen.getByTestId("main-screen-table-zone")).toHaveTextContent("Вторая");
    expect(screen.queryByText("Первая")).not.toBeInTheDocument();
  });

  it("показывает в заголовке полный логотип со ссылкой на главную", () => {
    render(<MainScreenLayout>Контент</MainScreenLayout>);

    const heading = screen.getByRole("heading", { level: 1, name: "TeachLoom" });
    const logo = within(heading).getByRole("img", { name: "TeachLoom" });
    expect(logo.getAttribute("src")).toContain("/brand/logo_full.svg");
    expect(logo).toHaveAttribute("height", "32");

    const logoLink = within(heading).getByRole("link", { name: "TeachLoom" });
    expect(logoLink).toHaveAttribute("href", "/");
  });

  it("рендерит горизонтальное главное меню с активным пунктом «Проекты»", () => {
    render(<MainScreenLayout>Контент</MainScreenLayout>);

    const nav = screen.getByRole("navigation", { name: "Главное меню" });
    expect(nav.querySelector(".ant-menu")).toHaveClass("ant-menu-horizontal");

    const projectsLink = within(nav).getByRole("link", { name: "Проекты" });
    expect(projectsLink).toHaveAttribute("href", "/");
    expect(projectsLink.closest(".ant-menu-item")).toHaveClass(
      "ant-menu-item-selected",
    );
  });

  it("показывает пункты «Проекты» и «Ученики» в этом порядке", () => {
    render(<MainScreenLayout>Контент</MainScreenLayout>);

    const nav = screen.getByRole("navigation", { name: "Главное меню" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual(["Проекты", "Ученики"]);
    expect(links[1]).toHaveAttribute("href", "/students");
  });

  it.each([
    ["/", "Проекты"],
    ["/students", "Ученики"],
    ["/students/x", "Ученики"],
    ["/studentsx", "Проекты"],
  ])("выделяет пункт меню по маршруту %s", (pathname, expected) => {
    navigation.pathname = pathname;
    render(<MainScreenLayout>Контент</MainScreenLayout>);

    expect(selectedMenuItems()).toEqual([expected]);
  });

  it("располагает в шапке логотип, затем меню, затем слот действий последним", () => {
    render(<MainScreenLayout>Контент</MainScreenLayout>);

    const top = screen.getByTestId("main-screen-top");
    const children = Array.from(top.children);
    expect(children).toEqual([
      screen.getByRole("heading", { name: "TeachLoom" }),
      screen.getByRole("navigation", { name: "Главное меню" }),
      screen.getByTestId("main-screen-actions-slot"),
    ]);
    expect(top).toHaveClass("ant-layout-header");
  });

  it("не содержит бокового меню и кнопки его сворачивания", () => {
    render(<MainScreenLayout>Контент</MainScreenLayout>);

    const shell = screen.getByTestId("main-screen");
    expect(Array.from(shell.children)).toEqual([
      screen.getByTestId("main-screen-top"),
      screen.getByTestId("main-screen-table-zone"),
    ]);
    expect(screen.getAllByRole("navigation")).toHaveLength(1);
    expect(
      screen.queryByRole("button", { name: /(Свернуть|Развернуть) меню/ }),
    ).not.toBeInTheDocument();
  });

  it("держит viewport shell без страничного overflow на корне и рабочей зоне", () => {
    render(<MainScreenLayout>Контент</MainScreenLayout>);

    const shell = screen.getByTestId("main-screen");
    expect(shell.className).toContain("main-screen");
    expect(getComputedStyle(shell).overflow).toBe("hidden");

    const zone = screen.getByTestId("main-screen-table-zone");
    expect(zone.className).toContain("main-screen__table-zone");
    expect(getComputedStyle(zone).overflow).toBe("hidden");
  });

  it("рендерит переданный actions в слоте действий и снимает aria-hidden", () => {
    const { rerender } = render(<MainScreenLayout>Контент</MainScreenLayout>);
    const slot = screen.getByTestId("main-screen-actions-slot");
    expect(slot).toHaveAttribute("aria-hidden", "true");

    rerender(
      <MainScreenLayout actions={<button type="button">Выйти</button>}>
        Контент
      </MainScreenLayout>,
    );
    expect(slot).not.toHaveAttribute("aria-hidden");
    expect(within(slot).getByRole("button", { name: "Выйти" })).toBeInTheDocument();
  });
});
