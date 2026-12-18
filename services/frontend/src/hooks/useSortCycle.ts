import { useCallback, useState } from "react";
import { nextSortState } from "@/lib/sort";
import type { SortState } from "@/types/ui/sort";

export function useSortCycle(initial: SortState = "none") {
  const [state, setState] = useState<SortState>(initial);
  const cycle = useCallback(() => {
    setState((prev) => nextSortState(prev));
  }, []);
  return { state, setState, cycle };
}
