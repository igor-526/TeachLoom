import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { ApiClientError } from "@/api";
import { setApiNotifier } from "@/lib/notifications";
import { server } from "@/test/msw";
import {
  buildProjectsQueryString,
  fetchProjectDetail,
  fetchProjects,
  INVALID_RESPONSE_MESSAGE,
  InvalidResponseError,
} from "./projects";

const BASE = "http://api.test";

const SAMPLE_CARD = {
  project_name: "proj_alpha",
  presentation_url: "http://127.0.0.1:8480/proj_alpha/",
  language: "EN" as const,
  name: "Альфа",
  description: "Описание проекта",
  created_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-02T12:00:00Z",
  extra_tag: "v1",
};

describe("projects service", () => {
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

  it("fetchProjects разбирает список и сохраняет дополнительные поля", async () => {
    server.use(
      http.get(`${BASE}/projects`, () => HttpResponse.json([SAMPLE_CARD])),
    );

    const result = await fetchProjects();
    expect(result).toEqual([SAMPLE_CARD]);
    expect(result[0]?.extra_tag).toBe("v1");
    expect(errorNotifier).not.toHaveBeenCalled();
  });

  it("fetchProjectDetail разбирает карточку с пустым и заполненным changes и кодирует project_name", async () => {
    let requestedPathname = "";
    const detailWithChanges = {
      ...SAMPLE_CARD,
      project_name: "folder with space/sub",
      meta: { level: 3 },
      changes: [
        {
          dt: "2026-12-01T10:00:00Z",
          description: "Создан",
          author: "igor",
        },
      ],
    };

    server.use(
      http.get(`${BASE}/projects/:projectName`, ({ request }) => {
        requestedPathname = new URL(request.url).pathname;
        return HttpResponse.json(detailWithChanges);
      }),
    );

    const encoded = await fetchProjectDetail("folder with space/sub");
    expect(requestedPathname).toBe(
      `/projects/${encodeURIComponent("folder with space/sub")}`,
    );
    expect(encoded).toEqual(detailWithChanges);
    expect(encoded.changes[0]?.author).toBe("igor");

    server.use(
      http.get(`${BASE}/projects/empty_changes`, () =>
        HttpResponse.json({
          ...SAMPLE_CARD,
          project_name: "empty_changes",
          changes: [],
        }),
      ),
    );
    const empty = await fetchProjectDetail("empty_changes");
    expect(empty.changes).toEqual([]);
  });

  it.each([
    [400, "Некорректный параметр", "error"],
    [404, "Проект не найден", "warning"],
    [500, "Ошибка сервера", "error"],
  ] as const)(
    "пробрасывает HTTP %s с уведомлением %s",
    async (status, detail, kind) => {
      server.use(
        http.get(`${BASE}/projects`, () =>
          HttpResponse.json({ detail }, { status }),
        ),
      );

      const err = await fetchProjects().catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ApiClientError);
      expect(err).toMatchObject({ status, detail });
      if (kind === "warning") {
        expect(warningNotifier).toHaveBeenCalledWith(detail);
        expect(errorNotifier).not.toHaveBeenCalled();
      } else {
        expect(errorNotifier).toHaveBeenCalledWith(detail);
        expect(warningNotifier).not.toHaveBeenCalled();
      }
    },
  );

  it("отклоняет невалидный ответ 200 для списка и уведомляет об ошибке", async () => {
    server.use(
      http.get(`${BASE}/projects`, () =>
        HttpResponse.json([{ project_name: "broken" }]),
      ),
    );

    const err = await fetchProjects().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(InvalidResponseError);
    expect((err as Error).message).toBe(INVALID_RESPONSE_MESSAGE);
    expect(errorNotifier).toHaveBeenCalledWith(INVALID_RESPONSE_MESSAGE);
  });

  it("отклоняет невалидный ответ 200 для карточки проекта (без changes)", async () => {
    server.use(
      http.get(`${BASE}/projects/broken`, () => HttpResponse.json(SAMPLE_CARD)),
    );

    const err = await fetchProjectDetail("broken").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(InvalidResponseError);
    expect(errorNotifier).toHaveBeenCalledWith(INVALID_RESPONSE_MESSAGE);
  });
  it("buildProjectsQueryString собирает повторяемый language, игнорирует пробельные фильтры и пропускает sort_dir без sort_by", () => {
    expect(buildProjectsQueryString()).toBe("");
    expect(
      buildProjectsQueryString({
        languages: [],
        name: "   ",
        description: "",
        sortBy: null,
        sortDir: "desc",
      }),
    ).toBe("");
    expect(
      buildProjectsQueryString({
        languages: ["", "EN"],
        name: "kitchen$",
        description: "игр",
        sortBy: "language",
        sortDir: "asc",
      }),
    ).toBe(
      "language=&language=EN&name=kitchen%24&description=%D0%B8%D0%B3%D1%80&sort_by=language&sort_dir=asc",
    );
    expect(buildProjectsQueryString({ sortBy: "name", sortDir: null })).toBe(
      "sort_by=name",
    );
  });

  it("fetchProjects передаёт query-параметры в GET /projects", async () => {
    let requestedSearch = "";
    server.use(
      http.get(`${BASE}/projects`, ({ request }) => {
        requestedSearch = new URL(request.url).search;
        return HttpResponse.json([SAMPLE_CARD]);
      }),
    );

    await fetchProjects({ languages: ["", "CN"], sortBy: "name", sortDir: "desc" });
    expect(requestedSearch).toBe(
      "?language=&language=CN&sort_by=name&sort_dir=desc",
    );
  });

  it("fetchProjects передаёт folder_id только для папки", async () => {
    const searches: string[] = [];
    server.use(
      http.get(`${BASE}/projects`, ({ request }) => {
        searches.push(new URL(request.url).search);
        return HttpResponse.json([SAMPLE_CARD]);
      }),
    );

    await fetchProjects({ folderId: "f-1", name: "урок" });
    await fetchProjects({ folderId: null, name: "урок" });
    expect(searches).toEqual([
      `?folder_id=f-1&name=${encodeURIComponent("урок")}`,
      `?name=${encodeURIComponent("урок")}`,
    ]);
    expect(buildProjectsQueryString({ folderId: "" })).toBe("");
  });

  it("отклоняет ответ списка с недопустимым значением language", async () => {
    server.use(
      http.get(`${BASE}/projects`, () =>
        HttpResponse.json([{ ...SAMPLE_CARD, language: "RU" }]),
      ),
    );

    const err = await fetchProjects().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(InvalidResponseError);
    expect(errorNotifier).toHaveBeenCalledWith(INVALID_RESPONSE_MESSAGE);
  });
});
