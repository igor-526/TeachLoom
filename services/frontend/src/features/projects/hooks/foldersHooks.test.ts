import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "@/api";
import { setApiNotifier } from "@/lib/notifications";
import type { FolderCardDto, FolderDetailDto } from "@/types/api/folders";
import type { ProjectsDropTarget } from "@/types/ui/projectsTable";
import * as foldersService from "../services/folders";
import * as projectsService from "../services/projects";
import { useFolderActions } from "./useFolderActions";
import { useFolderPath } from "./useFolderPath";
import { useFoldersList } from "./useFoldersList";
import {
  isAllowedDropTarget,
  useProjectsDragAndDrop,
} from "./useProjectsDragAndDrop";
import {
  TEXT_FILTER_DEBOUNCE_MS,
  useProjectsFilters,
  useProjectsList,
} from "./useProjectsList";
import { useProjectsSelection } from "./useProjectsSelection";

const FOLDER_A = "11111111-1111-4111-8111-111111111111";
const FOLDER_B = "22222222-2222-4222-8222-222222222222";

const CARD_A: FolderCardDto = {
  id: FOLDER_A,
  name: "Уроки",
  description: "",
  parent_id: null,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
};

const DETAIL_B: FolderDetailDto = {
  ...CARD_A,
  id: FOLDER_B,
  name: "Неделя 1",
  parent_id: FOLDER_A,
  path: [CARD_A],
};

function useScreenData(folderId: string | null) {
  const filters = useProjectsFilters();
  const selection = useProjectsSelection(filters, folderId);
  const folders = useFoldersList(
    selection.foldersQuery ?? {},
    selection.foldersQuery !== null,
  );
  const projects = useProjectsList(selection.projectsQuery);
  return { filters, selection, folders, projects };
}

describe("folders hooks", () => {
  const errorNotifier = vi.fn();
  const warningNotifier = vi.fn();

  beforeEach(() => {
    setApiNotifier({ error: errorNotifier, warning: warningNotifier });
    errorNotifier.mockClear();
    warningNotifier.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    setApiNotifier(null);
  });

  it("локальная выборка в папке и в корне: папки уровня и проекты с folder_id", async () => {
    const foldersSpy = vi
      .spyOn(foldersService, "fetchFolders")
      .mockResolvedValue([CARD_A]);
    const projectsSpy = vi
      .spyOn(projectsService, "fetchProjects")
      .mockResolvedValue([]);

    const { result, rerender } = renderHook(
      ({ folderId }: { folderId: string | null }) => useScreenData(folderId),
      { initialProps: { folderId: FOLDER_A as string | null } },
    );

    await waitFor(() => expect(result.current.folders.loading).toBe(false));
    expect(result.current.selection.isGlobal).toBe(false);
    expect(result.current.folders.folders).toEqual([CARD_A]);
    expect(foldersSpy.mock.calls[0]?.[0]).toMatchObject({ parentId: FOLDER_A });
    expect(projectsSpy.mock.calls[0]?.[0]).toMatchObject({ folderId: FOLDER_A });

    rerender({ folderId: null });
    await waitFor(() => expect(foldersSpy).toHaveBeenCalledTimes(2));
    expect(foldersSpy.mock.calls[1]?.[0]).toMatchObject({ parentId: null });
    expect(projectsSpy.mock.calls.at(-1)?.[0]?.folderId).toBeUndefined();
  });

  it("глобальный режим: только сортировка остаётся локальной, фильтр делает выборку глобальной", async () => {
    vi.useFakeTimers();
    const foldersSpy = vi
      .spyOn(foldersService, "fetchFolders")
      .mockResolvedValue([CARD_A]);
    const projectsSpy = vi
      .spyOn(projectsService, "fetchProjects")
      .mockResolvedValue([]);

    const { result } = renderHook(() => useScreenData(FOLDER_A));
    expect(result.current.filters.globalMode).toBe(false);

    act(() => {
      result.current.filters.toggleGlobalMode();
      result.current.filters.cycleSort("language");
    });
    expect(result.current.filters.globalMode).toBe(true);
    expect(result.current.filters.isGlobalSelection).toBe(false);
    expect(result.current.selection.foldersQuery).toMatchObject({
      parentId: FOLDER_A,
      sortBy: null,
      sortDir: null,
    });
    expect(result.current.selection.projectsQuery).toMatchObject({
      folderId: FOLDER_A,
      sortBy: "language",
    });

    act(() => {
      result.current.filters.cycleSort("name");
    });
    expect(result.current.selection.foldersQuery).toMatchObject({
      sortBy: "name",
      sortDir: "asc",
    });

    act(() => {
      result.current.filters.setName("урок");
    });
    expect(result.current.filters.isGlobalSelection).toBe(false);
    act(() => {
      vi.advanceTimersByTime(TEXT_FILTER_DEBOUNCE_MS);
    });
    expect(result.current.filters.isGlobalSelection).toBe(true);
    expect(result.current.selection.isGlobal).toBe(true);
    expect(result.current.selection.foldersQuery).toBeNull();
    expect(result.current.selection.projectsQuery).toMatchObject({
      folderId: null,
      name: "урок",
    });
    expect(result.current.folders).toMatchObject({
      folders: [],
      loading: false,
    });

    const foldersCalls = foldersSpy.mock.calls.length;
    act(() => {
      result.current.filters.reset();
    });
    expect(result.current.filters.globalMode).toBe(true);
    expect(result.current.filters.isGlobalSelection).toBe(false);
    expect(result.current.selection.foldersQuery).toMatchObject({
      parentId: FOLDER_A,
      name: "",
      sortBy: null,
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(foldersSpy.mock.calls.length).toBeGreaterThan(foldersCalls);
    expect(projectsSpy.mock.calls.at(-1)?.[0]).toMatchObject({
      folderId: FOLDER_A,
    });
    expect(projectsSpy.mock.calls.at(-1)?.[0]?.name).toBeUndefined();

    act(() => {
      result.current.filters.toggleGlobalMode();
      result.current.filters.setLanguages(["EN"]);
    });
    expect(result.current.filters.isGlobalSelection).toBe(false);
  });

  it("useFoldersList отменяет устаревший запрос и показывает ошибку", async () => {
    const signals: AbortSignal[] = [];
    vi.spyOn(foldersService, "fetchFolders").mockImplementation(
      (_query, signal) => {
        if (signal) {
          signals.push(signal);
        }
        if (signals.length === 2) {
          return Promise.reject(new ApiClientError(500, "Сбой"));
        }
        return new Promise(() => {});
      },
    );

    const { result, rerender } = renderHook(
      ({ parentId }: { parentId: string | null }) =>
        useFoldersList({ parentId }, true),
      { initialProps: { parentId: null as string | null } },
    );
    expect(result.current.loading).toBe(true);

    rerender({ parentId: FOLDER_A });
    expect(signals[0]?.aborted).toBe(true);
    await waitFor(() => expect(result.current.error).toBe("Сбой"));
    expect(result.current.folders).toEqual([]);

    const disabled = renderHook(() => useFoldersList({ parentId: null }, false));
    expect(disabled.result.current).toMatchObject({
      folders: [],
      loading: false,
      error: null,
    });
  });

  it("useFoldersList перезагружает список", async () => {
    const spy = vi
      .spyOn(foldersService, "fetchFolders")
      .mockResolvedValueOnce([CARD_A])
      .mockResolvedValueOnce([]);
    const { result } = renderHook(() => useFoldersList({}, true));
    await waitFor(() => expect(result.current.folders).toEqual([CARD_A]));
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.folders).toEqual([]));
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("useProjectsList с enabled=false не отправляет запрос", () => {
    const spy = vi.spyOn(projectsService, "fetchProjects");
    const { result } = renderHook(() =>
      useProjectsList({ folderId: FOLDER_A }, { enabled: false }),
    );
    expect(result.current).toMatchObject({ projects: [], loading: false });
    expect(spy).not.toHaveBeenCalled();
  });

  it("useFolderPath: корень, путь, 404, некорректный id и ошибка", async () => {
    const spy = vi
      .spyOn(foldersService, "fetchFolder")
      .mockResolvedValueOnce(DETAIL_B)
      .mockRejectedValueOnce(new ApiClientError(404, "Папка не найдена"))
      .mockRejectedValueOnce(new ApiClientError(500, "Сбой"));

    const { result, rerender } = renderHook(
      ({ folderId }: { folderId: string | null }) => useFolderPath(folderId),
      { initialProps: { folderId: null as string | null } },
    );
    expect(result.current).toMatchObject({ folder: null, loading: false, notFound: false });

    rerender({ folderId: FOLDER_B });
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.folder).toEqual(DETAIL_B));

    rerender({ folderId: FOLDER_A });
    await waitFor(() => expect(result.current.notFound).toBe(true));
    expect(result.current.error).toBeNull();

    rerender({ folderId: "not-a-uuid" });
    expect(result.current).toMatchObject({ notFound: true, loading: false });

    rerender({ folderId: FOLDER_B });
    await waitFor(() => expect(result.current.error).toBe("Сбой"));
    act(() => result.current.reload());
    expect(spy).toHaveBeenCalledTimes(4);
  });

  it("useFolderActions вызывает onChanged только после успеха", async () => {
    const onChanged = vi.fn();
    vi.spyOn(foldersService, "createFolder").mockResolvedValue(CARD_A);
    vi.spyOn(foldersService, "updateFolder").mockResolvedValue(CARD_A);
    const applySpy = vi
      .spyOn(foldersService, "applyFolderActions")
      .mockResolvedValueOnce({ status: "ok" })
      .mockRejectedValueOnce(new ApiClientError(400, "Конфликт"));

    const { result } = renderHook(() => useFolderActions(onChanged));

    await act(async () => {
      await result.current.create({ name: "Уроки", description: "", parent_id: null });
      await result.current.update(FOLDER_A, { name: "Уроки", description: "" });
      await result.current.apply({ source_folder_id: null });
    });
    expect(onChanged).toHaveBeenCalledTimes(3);

    let error: unknown = null;
    await act(async () => {
      error = await result.current
        .apply({ source_folder_id: null })
        .catch((e: unknown) => e);
    });
    expect(error).toBeInstanceOf(ApiClientError);
    expect(onChanged).toHaveBeenCalledTimes(3);
    expect(result.current.pending).toBe(false);
    expect(applySpy).toHaveBeenCalledTimes(2);
  });

  it("isAllowedDropTarget: проект не цель для корня, папка не цель сама себе и текущему уровню", () => {
    const project = { kind: "project" as const, projectName: "p", title: "P" };
    const folder = { kind: "folder" as const, id: FOLDER_B, title: "B" };
    const root: ProjectsDropTarget = { key: "crumb:root", folderId: null, title: "Проекты" };
    const toA: ProjectsDropTarget = { key: `folder:${FOLDER_A}`, folderId: FOLDER_A, title: "A" };
    const toB: ProjectsDropTarget = { key: `folder:${FOLDER_B}`, folderId: FOLDER_B, title: "B" };

    expect(isAllowedDropTarget(null, toA, null)).toBe(false);
    expect(isAllowedDropTarget(project, root, FOLDER_A)).toBe(false);
    expect(isAllowedDropTarget(project, toB, FOLDER_A)).toBe(true);
    expect(isAllowedDropTarget(folder, root, FOLDER_A)).toBe(true);
    expect(isAllowedDropTarget(folder, toB, FOLDER_A)).toBe(false);
    expect(isAllowedDropTarget(folder, toA, FOLDER_A)).toBe(false);
  });

  it("useProjectsDragAndDrop сбрасывает перетаскивание по Escape и при выключении", () => {
    const onDropItem = vi.fn();
    const { result, rerender } = renderHook(
      ({ enabled }: { enabled: boolean }) =>
        useProjectsDragAndDrop({ enabled, currentFolderId: null, onDropItem }),
      { initialProps: { enabled: true } },
    );
    const item = { kind: "folder" as const, id: FOLDER_B, title: "B" };
    const target: ProjectsDropTarget = { key: `folder:${FOLDER_A}`, folderId: FOLDER_A, title: "A" };
    const event = { preventDefault: vi.fn(), dataTransfer: null } as never;

    act(() => result.current.sourceProps(item).onDragStart(event));
    expect(result.current.dragItem).toEqual(item);
    act(() => result.current.targetProps(target).onDragEnter(event));
    expect(result.current.overKey).toBe(target.key);

    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(result.current.dragItem).toBeNull();
    expect(result.current.overKey).toBeNull();

    act(() => result.current.sourceProps(item).onDragStart(event));
    rerender({ enabled: false });
    expect(result.current.dragItem).toBeNull();
    expect(result.current.sourceProps(item).draggable).toBe(false);
    act(() => result.current.targetProps(target).onDrop(event));
    expect(onDropItem).not.toHaveBeenCalled();
  });
});
