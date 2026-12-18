import type { ReactNode } from "react";

/** Строка поиска text-фильтра (regex CI — на стороне API). */
export type TextFilterValue = string;

/** Multi-select enum; семантика OR — на стороне API/feature. */
export type EnumFilterValue = string[];

/** Диапазон даты без времени (`YYYY-MM-DD` или null). */
export type DateRangeFilterValue = {
  from?: string | null;
  to?: string | null;
};

/** Диапазон даты-времени (ISO-строки или null). */
export type DateTimeRangeFilterValue = {
  from?: string | null;
  to?: string | null;
};

export type EnumFilterOption = {
  label: string;
  value: string;
};

export type DateFilterPopoverProps = {
  value?: DateRangeFilterValue;
  defaultValue?: DateRangeFilterValue;
  onChange?: (value: DateRangeFilterValue) => void;
  trigger?: ReactNode;
};

export type DateTimeFilterPopoverProps = {
  value?: DateTimeRangeFilterValue;
  defaultValue?: DateTimeRangeFilterValue;
  onChange?: (value: DateTimeRangeFilterValue) => void;
  trigger?: ReactNode;
};

export type EnumFilterPopoverProps = {
  options: EnumFilterOption[];
  value?: EnumFilterValue;
  defaultValue?: EnumFilterValue;
  onChange?: (value: EnumFilterValue) => void;
  trigger?: ReactNode;
  ariaLabel?: string;
};

export type TextFilterPopoverProps = {
  value?: TextFilterValue;
  defaultValue?: TextFilterValue;
  onChange?: (value: TextFilterValue) => void;
  placeholder?: string;
  trigger?: ReactNode;
  ariaLabel?: string;
  inputAriaLabel?: string;
  allowClear?: boolean;
};
