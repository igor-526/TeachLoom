import type { SortState } from "@/types/ui/sort";

export function nextSortState(state: SortState): SortState {
  if (state === "none") return "asc";
  if (state === "asc") return "desc";
  return "none";
}
