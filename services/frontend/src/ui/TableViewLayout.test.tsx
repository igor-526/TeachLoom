import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TableViewLayout } from "./TableViewLayout";

describe("TableViewLayout", () => {
  it("рендерит toolbar и содержимое таблицы с overflow: hidden на теле", () => {
    render(
      <TableViewLayout toolbar={<span>Панель действий</span>}>
        <div data-testid="table-stub">Таблица</div>
      </TableViewLayout>,
    );

    expect(screen.getByTestId("table-view-toolbar")).toHaveTextContent(
      "Панель действий",
    );
    const body = screen.getByTestId("table-view-body");
    expect(body).toContainElement(screen.getByTestId("table-stub"));
    expect(getComputedStyle(body).overflow).toBe("hidden");
  });

  it("не рендерит toolbar, если он не передан", () => {
    render(
      <TableViewLayout>
        <span>Только тело</span>
      </TableViewLayout>,
    );

    expect(screen.queryByTestId("table-view-toolbar")).not.toBeInTheDocument();
    expect(screen.getByTestId("table-view-body")).toHaveTextContent("Только тело");
  });
});
