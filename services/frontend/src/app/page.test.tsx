import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import HomePage from "./page";

vi.mock("@/features/projects/app/page", () => ({
  default: () => <div data-testid="projects-page-stub">Проекты</div>,
}));

describe("HomePage", () => {
  it("монтирует ProjectsPage без повторной оболочки", () => {
    render(<HomePage />);

    expect(
      screen.queryByRole("heading", { name: "TeachLoom" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("main-screen")).not.toBeInTheDocument();
    expect(screen.getByTestId("projects-page-stub")).toBeInTheDocument();
  });
});
