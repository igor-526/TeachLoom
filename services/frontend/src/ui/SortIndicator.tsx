"use client";

import { CaretDownOutlined, CaretUpOutlined } from "@ant-design/icons";
import type { SortIndicatorProps } from "@/types/ui/primitives";

export function SortIndicator({
  state,
  onCycle,
  ariaLabel,
}: SortIndicatorProps) {
  const label =
    state === "asc"
      ? "Сортировка по возрастанию"
      : state === "desc"
        ? "Сортировка по убыванию"
        : "Без сортировки";

  return (
    <button
      type="button"
      data-testid="sort-indicator"
      data-state={state}
      aria-label={ariaLabel ?? label}
      onClick={onCycle}
      style={{
        display: "inline-flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 0,
        padding: 0,
        margin: 0,
        border: "none",
        background: "transparent",
        cursor: onCycle ? "pointer" : "default",
        lineHeight: 1,
        fontSize: 10,
        color: state === "none" ? "#bfbfbf" : "#1677ff",
      }}
    >
      <CaretUpOutlined
        data-testid="sort-asc"
        style={{ opacity: state === "asc" ? 1 : state === "none" ? 0.35 : 0.2 }}
      />
      <CaretDownOutlined
        data-testid="sort-desc"
        style={{
          opacity: state === "desc" ? 1 : state === "none" ? 0.35 : 0.2,
        }}
      />
    </button>
  );
}
