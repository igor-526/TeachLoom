import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MainScreenLayout } from "./MainScreenLayout";
import HomePage from "./page";

describe("MainScreenLayout", () => {
  it("сохраняет заголовок при смене содержимого", () => {
    const { rerender } = render(<MainScreenLayout>Первая</MainScreenLayout>);
    const heading = screen.getByRole("heading", { name: "TeachLoom" });
    rerender(<MainScreenLayout>Вторая</MainScreenLayout>);
    expect(screen.getByRole("heading", { name: "TeachLoom" })).toBe(heading);
    expect(screen.getByTestId("main-screen-table-zone")).toHaveTextContent("Вторая");
    expect(screen.queryByText("Первая")).not.toBeInTheDocument();
  });

  it("показывает фиксированный верх с заголовком TeachLoom", () => {
    render(
      <MainScreenLayout>
        <HomePage />
      </MainScreenLayout>,
    );

    expect(screen.getByRole("heading", { name: "TeachLoom" })).toBeInTheDocument();
    expect(screen.getByTestId("main-screen-top")).toBeInTheDocument();
    expect(screen.getByTestId("main-screen-actions-slot")).toBeInTheDocument();
    expect(screen.getByTestId("home-empty")).toBeInTheDocument();
  });

  it("не рендерит боковое меню", () => {
    const { container } = render(
      <MainScreenLayout>
        <HomePage />
      </MainScreenLayout>,
    );

    expect(container.querySelector("aside")).toBeNull();
    expect(container.querySelector(".ant-layout-sider")).toBeNull();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("держит viewport shell без страничного overflow на корне", () => {
    render(
      <MainScreenLayout>
        <HomePage />
      </MainScreenLayout>,
    );

    const shell = screen.getByTestId("main-screen");
    expect(shell.className).toContain("main-screen");
    const zone = screen.getByTestId("main-screen-table-zone");
    expect(zone.className).toContain("main-screen__table-zone");
    expect(getComputedStyle(zone).overflow).toBe("hidden");
  });
});
