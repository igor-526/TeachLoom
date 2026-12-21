import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "@/api";
import { setApiNotifier } from "@/lib/notifications";
import { server } from "@/test/msw";
import {
  applyFolderActions,
  buildFoldersQueryString,
  createFolder,
  fetchFolder,
  fetchFolders,
  isFolderId,
  isNotFoundError,
  updateFolder,
  validateFolderForm,
} from "./folders";
import { INVALID_RESPONSE_MESSAGE, InvalidResponseError } from "./projects";

const BASE = "http://api.test";
const ROOT_ID = "11111111-1111-4111-8111-111111111111";
const CHILD_ID = "22222222-2222-4222-8222-222222222222";

const ROOT_CARD = {
  id: ROOT_ID,
  name: "Уроки",
  description: "Все уроки",
  parent_id: null,
  created_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-01T10:00:00Z",
};

const CHILD_CARD = {
  ...ROOT_CARD,
  id: CHILD_ID,
  name: "Неделя 1",
  description: "",
  parent_id: ROOT_ID,
};

describe("folders service", () => {
  const errorNotifier = vi.fn();
  const warningNotifier = vi.fn();

  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = BASE;
    setApiNotifier({ error: errorNotifier, warning: warningNotifier });
    errorNotifier.mockClear();
    warningNotifier.mockClear();
  });

  afterEach(() => {
    setApiNotifier(null);
    delete process.env.NEXT_PUBLIC_API_BASE_URL;
  });

  it("fetchFolders разбирает список и передаёт parent_id, фильтры и сортировку", async () => {
    const searches: string[] = [];
    server.use(
      http.get(`${BASE}/folders`, ({ request }) => {
        searches.push(new URL(request.url).search);
        return HttpResponse.json([CHILD_CARD]);
      }),
    );

    expect(await fetchFolders()).toEqual([CHILD_CARD]);
    await fetchFolders({
      parentId: ROOT_ID,
      name: "урок",
      description: "  ",
      sortBy: "description",
      sortDir: "desc",
    });
    await fetchFolders({ parentId: null, sortDir: "asc" });

    expect(searches).toEqual([
      "",
      `?parent_id=${ROOT_ID}&name=${encodeURIComponent("урок")}&sort_by=description&sort_dir=desc`,
      "",
    ]);
    expect(buildFoldersQueryString(undefined)).toBe("");
  });

  it("fetchFolder возвращает карточку с path", async () => {
    let requestedPath = "";
    const detail = { ...CHILD_CARD, path: [ROOT_CARD] };
    server.use(
      http.get(`${BASE}/folders/:folderId`, ({ request }) => {
        requestedPath = new URL(request.url).pathname;
        return HttpResponse.json(detail);
      }),
    );

    expect(await fetchFolder(CHILD_ID)).toEqual(detail);
    expect(requestedPath).toBe(`/folders/${CHILD_ID}`);
  });

  it("отклоняет некорректный ответ списка и карточки", async () => {
    server.use(
      http.get(`${BASE}/folders`, () =>
        HttpResponse.json([{ ...ROOT_CARD, parent_id: 5 }]),
      ),
      http.get(`${BASE}/folders/:folderId`, () => HttpResponse.json(ROOT_CARD)),
    );

    await expect(fetchFolders()).rejects.toBeInstanceOf(InvalidResponseError);
    await expect(fetchFolder(ROOT_ID)).rejects.toBeInstanceOf(
      InvalidResponseError,
    );
    expect(errorNotifier).toHaveBeenCalledWith(INVALID_RESPONSE_MESSAGE);
  });

  it("передаёт detail ошибок 404 и 400", async () => {
    server.use(
      http.get(`${BASE}/folders/:folderId`, () =>
        HttpResponse.json({ detail: "Папка не найдена" }, { status: 404 }),
      ),
      http.post(`${BASE}/folders`, () =>
        HttpResponse.json(
          { detail: "Папка с таким наименованием уже есть" },
          { status: 400 },
        ),
      ),
    );

    const notFound = await fetchFolder(ROOT_ID).catch((e: unknown) => e);
    expect(notFound).toBeInstanceOf(ApiClientError);
    expect(isNotFoundError(notFound)).toBe(true);
    expect(warningNotifier).toHaveBeenCalledWith("Папка не найдена");

    const conflict = await createFolder({
      name: "Уроки",
      description: "",
      parent_id: null,
    }).catch((e: unknown) => e);
    expect(conflict).toBeInstanceOf(ApiClientError);
    expect((conflict as ApiClientError).status).toBe(400);
    expect(isNotFoundError(conflict)).toBe(false);
    expect(errorNotifier).toHaveBeenCalledWith(
      "Папка с таким наименованием уже есть",
    );
  });

  it("createFolder и updateFolder отправляют POST с телом", async () => {
    const bodies: Array<{ path: string; body: unknown }> = [];
    server.use(
      http.post(`${BASE}/folders`, async ({ request }) => {
        bodies.push({ path: "/folders", body: await request.json() });
        return HttpResponse.json(CHILD_CARD);
      }),
      http.post(`${BASE}/folders/:folderId`, async ({ request }) => {
        bodies.push({
          path: new URL(request.url).pathname,
          body: await request.json(),
        });
        return HttpResponse.json({ ...CHILD_CARD, name: "Неделя 2" });
      }),
    );

    expect(
      await createFolder({ name: "Неделя 1", description: "", parent_id: ROOT_ID }),
    ).toEqual(CHILD_CARD);
    const updated = await updateFolder(CHILD_ID, {
      name: "Неделя 2",
      description: "",
    });
    expect(updated.name).toBe("Неделя 2");
    expect(bodies).toEqual([
      {
        path: "/folders",
        body: { name: "Неделя 1", description: "", parent_id: ROOT_ID },
      },
      {
        path: `/folders/${CHILD_ID}`,
        body: { name: "Неделя 2", description: "" },
      },
    ]);
  });

  it("applyFolderActions отправляет батч и проверяет ответ", async () => {
    let body: unknown = null;
    server.use(
      http.post(`${BASE}/folders/actions`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ status: "ok" });
      }),
    );

    const payload = {
      source_folder_id: null,
      projects: { action: "copy" as const, source_ids: ["alpha"], target_id: ROOT_ID },
    };
    expect(await applyFolderActions(payload)).toEqual({ status: "ok" });
    expect(body).toEqual(payload);

    server.use(
      http.post(`${BASE}/folders/actions`, () =>
        HttpResponse.json({ status: "fail" }),
      ),
    );
    await expect(applyFolderActions(payload)).rejects.toBeInstanceOf(
      InvalidResponseError,
    );
  });

  it("validateFolderForm обрезает пробелы и проверяет длины", () => {
    expect(validateFolderForm({ name: "  Уроки ", description: " x " })).toEqual({
      ok: true,
      values: { name: "Уроки", description: "x" },
    });
    expect(validateFolderForm({ name: "   ", description: "" })).toEqual({
      ok: false,
      errors: { name: "Введите наименование папки" },
    });
    expect(
      validateFolderForm({ name: "a".repeat(101), description: "b".repeat(501) }),
    ).toEqual({
      ok: false,
      errors: {
        name: "Наименование — не более 100 символов",
        description: "Описание — не более 500 символов",
      },
    });
    expect(
      validateFolderForm({ name: ` ${"a".repeat(100)} `, description: "" }).ok,
    ).toBe(true);
  });

  it("isFolderId распознаёт только UUID", () => {
    expect(isFolderId(ROOT_ID)).toBe(true);
    expect(isFolderId(ROOT_ID.toUpperCase())).toBe(true);
    expect(isFolderId("actions")).toBe(false);
    expect(isFolderId("")).toBe(false);
  });
});
