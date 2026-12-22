"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import type { ScheduleUrlState } from "@/types/ui/schedule";
import { formatWeekParam, parseWeekParam } from "../services/scheduleWeek";

export const WORKSPACE_QUERY_PARAM = "workspace";
export const WEEK_QUERY_PARAM = "week";

export type UseScheduleUrlStateResult = ScheduleUrlState & {
  /** `null` — основной воркспейс, параметр убирается из адреса. */
  setWorkspace: (workspaceId: string | null) => void;
  setWeek: (monday: Date) => void;
};

/** Воркспейс и неделя в адресе `/schedule?workspace=<uuid>&week=YYYY-MM-DD`. */
export function useScheduleUrlState(): UseScheduleUrlStateResult {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname() || "/schedule";
  const workspaceRaw = searchParams.get(WORKSPACE_QUERY_PARAM);
  const weekRaw = searchParams.get(WEEK_QUERY_PARAM);
  const monday = useMemo(() => parseWeekParam(weekRaw), [weekRaw]);

  const navigate = useCallback(
    (update: (params: URLSearchParams) => void) => {
      const params = new URLSearchParams(searchParams.toString());
      update(params);
      const query = params.toString();
      router.push(query ? `${pathname}?${query}` : pathname);
    },
    [pathname, router, searchParams],
  );

  const setWorkspace = useCallback(
    (workspaceId: string | null) => {
      navigate((params) => {
        if (workspaceId) {
          params.set(WORKSPACE_QUERY_PARAM, workspaceId);
        } else {
          params.delete(WORKSPACE_QUERY_PARAM);
        }
      });
    },
    [navigate],
  );

  const setWeek = useCallback(
    (nextMonday: Date) => {
      navigate((params) => {
        params.set(WEEK_QUERY_PARAM, formatWeekParam(nextMonday));
      });
    },
    [navigate],
  );

  return {
    workspaceId: workspaceRaw || null,
    monday,
    setWorkspace,
    setWeek,
  };
}
