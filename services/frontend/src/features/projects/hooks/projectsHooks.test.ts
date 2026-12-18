import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "@/api";
import { setApiNotifier } from "@/lib/notifications";
import type { ProjectCardDto, ProjectDetailDto, ProjectsQueryDto } from "@/types/api/projects";
import * as projectsService from "../services/projects";
import { useProjectDetail } from "./useProjectDetail";
import { TEXT_FILTER_DEBOUNCE_MS, useProjectsFilters, useProjectsList } from "./useProjectsList";

const CARD_A: ProjectCardDto = {
  project_name: "alpha",
  presentation_url: "http://127.0.0.1:8480/alpha/",
  language: "EN",
  name: "Альфа",
  description: "Описание A",
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
};

const DETAIL_A: ProjectDetailDto = {
  ...CARD_A,
  changes: [],
};

const DETAIL_B: ProjectDetailDto = {
  project_name: "beta",
  presentation_url: "http://127.0.0.1:8480/beta/",
  language: "CN",
  name: "Бета",
  description: "Описание B",
  created_at: "2026-12-02T00:00:00Z",
  updated_at: "2026-12-02T00:00:00Z",
  changes: [{ dt: "2026-12-02T00:00:00Z", description: "Init" }],
};

describe("projects hooks", () => {
  const errorNotifier = vi.fn();
  const warningNotifier = vi.fn();

  beforeEach(() => {
    setApiNotifier({ error: errorNotifier, warning: warningNotifier });
    errorNotifier.mockClear();
    warningNotifier.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    setApiNotifier(null);
  });

  it("useProjectsList загружает список и поддерживает reload", async () => {
    const spy = vi
      .spyOn(projectsService, "fetchProjects")
      .mockResolvedValueOnce([CARD_A])
      .mockResolvedValueOnce([]);

    const { result } = renderHook(() => useProjectsList());
    expect(result.current.loading).toBe(true);

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.projects).toEqual([CARD_A]);
    expect(result.current.error).toBeNull();

    act(() => {
      result.current.reload();
    });
    expect(result.current.loading).toBe(true);

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.projects).toEqual([]);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("useProjectsList не дублирует toast для ApiClientError и уведомляет при сетевом сбое", async () => {
    vi.spyOn(projectsService, "fetchProjects")
      .mockRejectedValueOnce(new ApiClientError(404, "Не найдено"))
      .mockRejectedValueOnce(new TypeError("Failed to fetch"));

    const { result } = renderHook(() => useProjectsList());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe("Не найдено");
    expect(errorNotifier).not.toHaveBeenCalled();
    expect(warningNotifier).not.toHaveBeenCalled();

    act(() => {
      result.current.reload();
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe(projectsService.NETWORK_ERROR_MESSAGE);
    expect(errorNotifier).toHaveBeenCalledWith(
      projectsService.NETWORK_ERROR_MESSAGE,
    );
  });

  it("useProjectDetail сбрасывается при null и игнорирует устаревший ответ при смене projectName", async () => {
    let resolveA!: (value: ProjectDetailDto) => void;
    let resolveB!: (value: ProjectDetailDto) => void;
    let signalA: AbortSignal | undefined;

    vi.spyOn(projectsService, "fetchProjectDetail").mockImplementation(
      (name, signal) => {
        if (name === "alpha") {
          signalA = signal;
          return new Promise<ProjectDetailDto>((resolve) => {
            resolveA = resolve;
          });
        }
        return new Promise<ProjectDetailDto>((resolve) => {
          resolveB = resolve;
        });
      },
    );

    const { result, rerender } = renderHook(
      ({ name }: { name: string | null }) => useProjectDetail(name),
      { initialProps: { name: "alpha" as string | null } },
    );

    expect(result.current.loading).toBe(true);

    rerender({ name: "beta" });
    expect(signalA?.aborted).toBe(true);
    expect(result.current.loading).toBe(true);
    expect(result.current.project).toBeNull();

    act(() => {
      resolveB(DETAIL_B);
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.project).toEqual(DETAIL_B);

    // Устаревший ответ alpha не должен перезаписать beta
    act(() => {
      resolveA(DETAIL_A);
    });
    expect(result.current.project).toEqual(DETAIL_B);

    // Сброс при null
    rerender({ name: null });
    expect(result.current.loading).toBe(false);
    expect(result.current.project).toBeNull();
    expect(result.current.error).toBeNull();
  });

  it("useProjectDetail повторно загружает проект после закрытия и повторного открытия", async () => {
    const spy = vi
      .spyOn(projectsService, "fetchProjectDetail")
      .mockResolvedValueOnce(DETAIL_A)
      .mockResolvedValueOnce({ ...DETAIL_A, description: "Обновлено" });

    const { result, rerender } = renderHook(
      ({ name }: { name: string | null }) => useProjectDetail(name),
      { initialProps: { name: "alpha" as string | null } },
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.project?.description).toBe("Описание A");

    rerender({ name: null });
    expect(result.current.project).toBeNull();

    rerender({ name: "alpha" });
    expect(result.current.loading).toBe(true);
    expect(result.current.project).toBeNull();

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.project?.description).toBe("Обновлено");
    expect(spy).toHaveBeenCalledTimes(2);
  });
  it("useProjectsList передаёт query, отменяет предыдущий запрос и не перезапрашивает при пробельном вводе", async () => {
    let firstSignal: AbortSignal | undefined;
    const spy = vi
      .spyOn(projectsService, "fetchProjects")
      .mockImplementation((_query, signal) => {
        if (!firstSignal) {
          firstSignal = signal;
          return new Promise<ProjectCardDto[]>(() => {
            // оставляем pending до отмены
          });
        }
        return Promise.resolve([CARD_A]);
      });

    const { result, rerender } = renderHook(
      ({ query }: { query?: ProjectsQueryDto }) => useProjectsList(query),
      { initialProps: { query: { name: "" } as ProjectsQueryDto | undefined } },
    );

    expect(spy).toHaveBeenCalledTimes(1);

    // Пробельный ввод не меняет queryKey — повторного запроса нет.
    rerender({ query: { name: "   ", description: " " } });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(firstSignal?.aborted).toBe(false);

    // Реальная смена фильтра отменяет предыдущий запрос и делает новый.
    rerender({ query: { languages: ["", "EN"], sortBy: "name", sortDir: "asc" } });
    expect(firstSignal?.aborted).toBe(true);
    expect(spy).toHaveBeenCalledTimes(2);
    expect(spy.mock.calls[1]?.[0]).toEqual({
      languages: ["", "EN"],
      name: undefined,
      description: undefined,
      sortBy: "name",
      sortDir: "asc",
    });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.projects).toEqual([CARD_A]);
  });

  it("useProjectsFilters применяет debounce 300 мс и сбрасывает мгновенно с отменой таймера", () => {
    vi.useFakeTimers();
    try {
      const { result } = renderHook(() => useProjectsFilters());
      expect(result.current.isResetDisabled).toBe(true);

      act(() => {
        result.current.setName("   ");
      });
      expect(result.current.isResetDisabled).toBe(true);

      act(() => {
        result.current.setName("alpha");
        result.current.setDescription("desc");
      });
      expect(result.current.isResetDisabled).toBe(false);
      expect(result.current.appliedQuery.name).toBe("");

      act(() => {
        vi.advanceTimersByTime(TEXT_FILTER_DEBOUNCE_MS - 1);
      });
      expect(result.current.appliedQuery.name).toBe("");

      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(result.current.appliedQuery.name).toBe("alpha");
      expect(result.current.appliedQuery.description).toBe("desc");

      // Новый ввод и мгновенный сброс до истечения таймера.
      act(() => {
        result.current.setLanguages(["EN"]);
        result.current.cycleSort("name");
        result.current.setName("pending");
      });
      expect(result.current.appliedQuery.sortBy).toBe("name");
      expect(result.current.appliedQuery.sortDir).toBe("asc");

      act(() => {
        result.current.reset();
      });
      expect(result.current.isResetDisabled).toBe(true);
      expect(result.current.name).toBe("");
      expect(result.current.appliedQuery).toEqual({
        languages: [],
        name: "",
        description: "",
        sortBy: null,
        sortDir: null,
      });

      // После истечения старого таймера pending не должен вернуться.
      act(() => {
        vi.advanceTimersByTime(TEXT_FILTER_DEBOUNCE_MS);
      });
      expect(result.current.appliedQuery.name).toBe("");
    } finally {
      vi.useRealTimers();
    }
  });
});
