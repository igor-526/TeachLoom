/** Цвета иконки фильтра = SortIndicator. */
export const FILTER_ICON_INACTIVE = "#bfbfbf";
export const FILTER_ICON_ACTIVE = "#1677ff";

export function filterIconColor(active: boolean): string {
  return active ? FILTER_ICON_ACTIVE : FILTER_ICON_INACTIVE;
}

export function isTextFilterActive(value: string | undefined): boolean {
  return (value ?? "").trim().length > 0;
}

export function isEnumFilterActive(value: readonly string[] | undefined): boolean {
  return (value?.length ?? 0) > 0;
}

export function isRangeFilterActive(value?: {
  from?: string | null;
  to?: string | null;
}): boolean {
  return Boolean(value?.from || value?.to);
}
