"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import type { ScheduleTemplatesUrlState } from "@/types/ui/scheduleTemplates";
import {
  SCHEDULE_TEMPLATES_PATH,
  TEMPLATE_QUERY_PARAM,
  TEMPLATE_WEEK_QUERY_PARAM,
  WEEK_QUERY_PARAM,
  WORKSPACE_QUERY_PARAM,
  buildScheduleReturnHref,
  parseTemplateWeekParam,
} from "../services/calendarTemplates";
import { parseWeekParam } from "../services/scheduleWeek";

export type UseScheduleTemplatesUrlStateResult = ScheduleTemplatesUrlState & {
  /** `/schedule` с исходными `workspace`/`week`: их экран шаблонов не меняет. */
  returnHref: string;
  /** Смена шаблона сбрасывает неделю цикла на первую; `null` — первый шаблон списка. */
  setTemplate: (templateId: string | null) => void;
  /** Номер недели пишется вместе с шаблоном: перезагрузка откроет тот же шаблон. */
  setTemplateWeek: (templateId: string, position: number) => void;
};

/** Адрес `/schedule/templates?workspace=&week=&template=&templateWeek=`. */
export function useScheduleTemplatesUrlState(): UseScheduleTemplatesUrlStateResult {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname() || SCHEDULE_TEMPLATES_PATH;
  const workspaceRaw = searchParams.get(WORKSPACE_QUERY_PARAM);
  const weekRaw = searchParams.get(WEEK_QUERY_PARAM);
  const templateRaw = searchParams.get(TEMPLATE_QUERY_PARAM);
  const templateWeekRaw = searchParams.get(TEMPLATE_WEEK_QUERY_PARAM);
  const monday = useMemo(() => parseWeekParam(weekRaw), [weekRaw]);
  const templateWeek = useMemo(() => parseTemplateWeekParam(templateWeekRaw), [templateWeekRaw]);
  const returnHref = useMemo(
    () => buildScheduleReturnHref(workspaceRaw, weekRaw),
    [workspaceRaw, weekRaw],
  );

  const navigate = useCallback(
    (update: (params: URLSearchParams) => void) => {
      const params = new URLSearchParams(searchParams.toString());
      update(params);
      const query = params.toString();
      router.push(query ? `${pathname}?${query}` : pathname);
    },
    [pathname, router, searchParams],
  );

  const setTemplate = useCallback(
    (nextTemplateId: string | null) => {
      navigate((params) => {
        if (nextTemplateId) {
          params.set(TEMPLATE_QUERY_PARAM, nextTemplateId);
        } else {
          params.delete(TEMPLATE_QUERY_PARAM);
        }
        params.delete(TEMPLATE_WEEK_QUERY_PARAM);
      });
    },
    [navigate],
  );

  const setTemplateWeek = useCallback(
    (nextTemplateId: string, position: number) => {
      navigate((params) => {
        params.set(TEMPLATE_QUERY_PARAM, nextTemplateId);
        params.set(TEMPLATE_WEEK_QUERY_PARAM, String(position));
      });
    },
    [navigate],
  );

  return {
    workspaceId: workspaceRaw || null,
    weekParam: weekRaw || null,
    monday,
    templateId: templateRaw || null,
    templateWeek,
    returnHref,
    setTemplate,
    setTemplateWeek,
  };
}
