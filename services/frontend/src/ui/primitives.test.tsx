import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SettingOutlined } from "@ant-design/icons";
import { IconButton } from "./IconButton";
import { NumericBadge } from "./NumericBadge";
import { LogicalBadge } from "./LogicalBadge";
import { SortIndicator } from "./SortIndicator";
import { TextFilterPopover } from "./filters/TextFilterPopover";
import { EnumFilterPopover } from "./filters/EnumFilterPopover";
import { DateFilterPopover } from "./filters/DateFilterPopover";
import { DateTimeFilterPopover } from "./filters/DateTimeFilterPopover";

describe("UI primitives", () => {
  it("IconButton показывает tooltip при наведении", async () => {
    const user = userEvent.setup();
    render(<IconButton tooltip="Запустить" icon={<SettingOutlined />} />);
    const btn = screen.getByRole("button", { name: "Запустить" });
    await user.hover(btn);
    expect(
      await screen.findByRole("tooltip", {}, { timeout: 3000 }),
    ).toHaveTextContent("Запустить");
  });

  it("NumericBadge рендерит число поверх иконки", () => {
    const { container } = render(
      <NumericBadge count={3}>
        <SettingOutlined data-testid="badge-icon" />
      </NumericBadge>,
    );
    expect(container.querySelector(".ant-badge-count")).toHaveTextContent("3");
    expect(screen.getByTestId("badge-icon")).toBeInTheDocument();
  });

  it("LogicalBadge включает голубое состояние", () => {
    const { rerender } = render(
      <LogicalBadge active={false}>
        <span>off</span>
      </LogicalBadge>,
    );
    expect(screen.getByTestId("logical-badge")).toHaveAttribute(
      "data-active",
      "false",
    );
    rerender(
      <LogicalBadge active>
        <span>on</span>
      </LogicalBadge>,
    );
    const badge = screen.getByTestId("logical-badge");
    expect(badge).toHaveAttribute("data-active", "true");
    expect(badge).toHaveStyle({ borderColor: "#1677ff", color: "#1677ff" });
  });

  it("SortIndicator различает none/asc/desc", () => {
    const { rerender } = render(<SortIndicator state="none" />);
    expect(screen.getByTestId("sort-indicator")).toHaveAttribute(
      "data-state",
      "none",
    );
    rerender(<SortIndicator state="asc" />);
    expect(screen.getByTestId("sort-indicator")).toHaveAttribute(
      "data-state",
      "asc",
    );
    rerender(<SortIndicator state="desc" />);
    expect(screen.getByTestId("sort-indicator")).toHaveAttribute(
      "data-state",
      "desc",
    );
  });

  it("TextFilterPopover отдаёт строку live и красит иконку", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<TextFilterPopover onChange={onChange} />);
    const trigger = screen.getByRole("button", { name: "text-filter" });
    expect(trigger).toHaveAttribute("data-active", "false");
    expect(trigger).toHaveStyle({ color: "#bfbfbf" });
    await user.click(trigger);
    const input = await screen.findByLabelText("text-filter-input");
    expect(screen.getAllByRole("textbox")).toEqual([input]);
    expect(input).toHaveAttribute("placeholder", "Поиск");
    expect(input.closest(".ant-popover")?.textContent).toBe("");
    expect(document.querySelector(".ant-popover-title")).toBeNull();
    await user.clear(input);
    await user.type(input, "abc");
    expect(onChange).toHaveBeenCalled();
    expect(onChange.mock.calls.at(-1)?.[0]).toBe("abc");
    expect(screen.queryByRole("button", { name: "Применить" })).not.toBeInTheDocument();
    expect(trigger).toHaveAttribute("data-active", "true");
    expect(trigger).toHaveStyle({ color: "#1677ff" });
  });

  it("EnumFilterPopover inactive без значения / active с value", () => {
    const { rerender } = render(
      <EnumFilterPopover options={[{ label: "A", value: "a" }]} value={[]} />,
    );
    const btn = screen.getByRole("button", { name: "enum-filter" });
    expect(btn).toHaveAttribute("data-active", "false");
    expect(btn).toHaveStyle({ color: "#bfbfbf" });
    rerender(
      <EnumFilterPopover
        options={[{ label: "A", value: "a" }]}
        value={["a"]}
      />,
    );
    expect(btn).toHaveAttribute("data-active", "true");
    expect(btn).toHaveStyle({ color: "#1677ff" });
  });

  it("EnumFilterPopover отдаёт multi-select значения", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <EnumFilterPopover
        onChange={onChange}
        options={[
          { label: "Alpha", value: "a" },
          { label: "Beta", value: "b" },
        ]}
      />,
    );
    await user.click(screen.getByRole("button", { name: "enum-filter" }));
    await user.click(await screen.findByRole("checkbox", { name: "Alpha" }));
    expect(document.querySelector(".ant-popover-title")).toBeNull();
    expect(onChange).toHaveBeenLastCalledWith(["a"]);
    await user.click(screen.getByRole("checkbox", { name: "Beta" }));
    expect(onChange).toHaveBeenCalled();
    const last = onChange.mock.calls.at(-1)?.[0] as string[];
    expect(last).toEqual(expect.arrayContaining(["a", "b"]));
    expect(last).toHaveLength(2);
    await user.click(screen.getByRole("checkbox", { name: "Alpha" }));
    expect(onChange).toHaveBeenLastCalledWith(["b"]);
  });

  it.each([
    ["date-filter", DateFilterPopover],
    ["datetime-filter", DateTimeFilterPopover],
  ] as const)("%s: только От/До, очистка сразу снимает фильтр", async (name, Filter) => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Filter defaultValue={{ from: "2026-01-01", to: "2026-01-02" }} onChange={onChange} />);
    const trigger = screen.getByRole("button", { name });
    expect(trigger).toHaveStyle({ color: "#1677ff" });
    await user.click(trigger);
    const inputs = await screen.findAllByLabelText(`${name}-range`);
    expect(document.querySelector(".ant-popover-title")).toBeNull();
    const clear = screen.getByRole("img", { name: "close-circle" });
    fireEvent.mouseDown(clear);
    fireEvent.click(clear);
    expect(onChange).toHaveBeenLastCalledWith({ from: null, to: null });
    expect(trigger).toHaveStyle({ color: "#bfbfbf" });
    expect(inputs[0]).toHaveValue("");
    expect(inputs[1]).toHaveValue("");
    expect(inputs[0]).toHaveAttribute("placeholder", "От");
    expect(inputs[1]).toHaveAttribute("placeholder", "До");
  });

  it.each([
    ["date-filter", DateFilterPopover, "2026-01-01", "2026-01-01"],
    ["datetime-filter", DateTimeFilterPopover, "2026-01-01 10:15:30", new Date("2026-01-01T10:15:30").toISOString()],
  ] as const)("%s применяет каждую границу отдельно", async (name, Filter, text, value) => {
    const user = userEvent.setup();
    for (const placeholder of ["От", "До"]) {
      const onChange = vi.fn();
      const { unmount } = render(<Filter onChange={onChange} />);
      const trigger = screen.getByRole("button", { name });
      await user.click(trigger);
      const input = await screen.findByPlaceholderText(placeholder);
      await user.click(input);
      fireEvent.change(input, { target: { value: text } });
      expect(onChange).toHaveBeenLastCalledWith({
        from: placeholder === "От" ? value : null,
        to: placeholder === "До" ? value : null,
      });
      expect(trigger).toHaveStyle({ color: "#1677ff" });
      unmount();
    }
  });

  it("DateFilterPopover принимает from/to снаружи", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <DateFilterPopover
        value={{ from: "2026-01-01", to: "2026-01-31" }}
        onChange={onChange}
      />,
    );
    await user.click(screen.getByRole("button", { name: "date-filter" }));
    const inputs = await screen.findAllByLabelText("date-filter-range");
    expect(inputs).toHaveLength(2);
    expect(inputs[0]).toHaveValue("2026-01-01");
    expect(inputs[1]).toHaveValue("2026-01-31");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("DateTimeFilterPopover показывает диапазон со временем", async () => {
    const user = userEvent.setup();
    render(
      <DateTimeFilterPopover
        value={{
          from: "2026-01-01T10:15:30",
          to: "2026-01-02T12:00:00",
        }}
      />,
    );
    await user.click(screen.getByRole("button", { name: "datetime-filter" }));
    const inputs = await screen.findAllByLabelText("datetime-filter-range");
    expect(inputs).toHaveLength(2);
    expect(inputs[0]).toHaveValue("2026-01-01 10:15:30");
    expect(inputs[1]).toHaveValue("2026-01-02 12:00:00");
  });
});
