import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import HomePage from "./page";

describe("HomePage", () => {
  it("рендерит стартовую заглушку без повторной оболочки", () => {
    render(<HomePage />);

    expect(screen.queryByRole("heading", { name: "TeachLoom" })).not.toBeInTheDocument();
    expect(screen.queryByTestId("main-screen")).not.toBeInTheDocument();
    expect(screen.getByTestId("home-empty")).toBeInTheDocument();
  });
});
