import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MainScreenLayout } from "./MainScreenLayout";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
}));

describe("MainScreenLayout", () => {
  it("сохраняет заголовок при смене содержимого и переключении меню", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<MainScreenLayout>Первая</MainScreenLayout>);
    const heading = screen.getByRole("heading", { name: "TeachLoom" });

    rerender(<MainScreenLayout>Вторая</MainScreenLayout>);
    expect(screen.getByRole("heading", { name: "TeachLoom" })).toBe(heading);
    expect(screen.getByTestId("main-screen-table-zone")).toHaveTextContent("Вторая");
    expect(screen.queryByText("Первая")).not.toBeInTheDocument();

    await user.click(screen.getByTestId("main-screen-sider-toggle"));
    expect(screen.getByRole("heading", { name: "TeachLoom" })).toBe(heading);
  });

  it("показывает фиксированный верх с заголовком TeachLoom и слотом действий", () => {
    render(<MainScreenLayout>Контент</MainScreenLayout>);

    expect(screen.getByRole("heading", { name: "TeachLoom" })).toBeInTheDocument();
    expect(screen.getByTestId("main-screen-top")).toBeInTheDocument();
    expect(screen.getByTestId("main-screen-actions-slot")).toBeInTheDocument();
  });

  it("рендерит боковое меню с активным пунктом «Проекты» по умолчанию", () => {
    render(<MainScreenLayout>Контент</MainScreenLayout>);

    const nav = screen.getByRole("navigation", { name: "Главное меню" });
    expect(nav).toBeInTheDocument();

    const projectsLink = screen.getByRole("link", { name: "Проекты" });
    expect(projectsLink).toHaveAttribute("href", "/");
    expect(projectsLink.closest(".ant-menu-item")).toHaveClass(
      "ant-menu-item-selected",
    );

    const sider = screen.getByTestId("main-screen-sider");
    expect(sider).not.toHaveClass("ant-layout-sider-collapsed");
  });

  it("сворачивает и разворачивает боковое меню по кнопке", async () => {
    const user = userEvent.setup();
    render(<MainScreenLayout>Контент</MainScreenLayout>);

    const sider = screen.getByTestId("main-screen-sider");
    const toggle = screen.getByRole("button", { name: "Свернуть меню" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(sider).not.toHaveClass("ant-layout-sider-collapsed");

    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-label", "Развернуть меню");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(sider).toHaveClass("ant-layout-sider-collapsed");

    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-label", "Свернуть меню");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(sider).not.toHaveClass("ant-layout-sider-collapsed");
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
    expect(screen.getByRole("button", { name: "Выйти" })).toBeInTheDocument();
  });
});
