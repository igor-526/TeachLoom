import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "@/api";
import { setApiNotifier } from "@/lib/notifications";
import { server } from "@/test/msw";
import {
  createStudentGroup,
  deleteStudentGroup,
  fetchStudentGroup,
  fetchStudentGroups,
  splitGroupMembers,
  updateStudentGroup,
  validateStudentGroupForm,
} from "./studentGroups";
import { InvalidResponseError } from "./students";

const BASE = "http://api.test";
const GROUP_ID = "33333333-3333-4333-8333-333333333333";
const IVANOV_ID = "11111111-1111-4111-8111-111111111111";
const PETROV_ID = "22222222-2222-4222-8222-222222222222";

const GROUP = { id: GROUP_ID, name: "Группа А", comment: "" };
const IVANOV = {
  id: IVANOV_ID,
  last_name: "Иванов",
  first_name: "Иван",
  middle_name: "Петрович",
  comment: "",
};
const PETROV = {
  id: PETROV_ID,
  last_name: "Петров",
  first_name: "Пётр",
  middle_name: "",
  comment: "",
};

describe("studentGroups service", () => {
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

  it("validateStudentGroupForm проверяет наименование и комментарий", () => {
    expect(validateStudentGroupForm({ name: "  ", comment: "К".repeat(1001) })).toEqual({
      ok: false,
      errors: {
        name: "Введите наименование группы",
        comment: "Комментарий — не более 1000 символов",
      },
    });
    expect(validateStudentGroupForm({ name: "Н".repeat(101), comment: "" }).ok).toBe(
      false,
    );
    expect(validateStudentGroupForm({ name: " Группа ", comment: " " })).toEqual({
      ok: true,
      values: { name: "Группа", comment: "" },
    });
  });

  it("splitGroupMembers фильтрует обе панели и считает полные числа", () => {
    const members = new Set([IVANOV_ID]);
    const students = [IVANOV, PETROV];
    expect(splitGroupMembers(students, members, "")).toEqual({
      inGroup: [IVANOV],
      outGroup: [PETROV],
      inCount: 1,
      outCount: 1,
    });
    expect(splitGroupMembers(students, members, "петр")).toEqual({
      inGroup: [IVANOV],
      outGroup: [PETROV],
      inCount: 1,
      outCount: 1,
    });
    expect(splitGroupMembers(students, members, "иванов ив")).toEqual({
      inGroup: [IVANOV],
      outGroup: [],
      inCount: 1,
      outCount: 1,
    });
  });

  it("разбирает список и карточку группы и отклоняет неверный ответ", async () => {
    const detail = { ...GROUP, student_ids: [IVANOV_ID] };
    server.use(
      http.get(`${BASE}/student-groups`, () => HttpResponse.json([GROUP])),
      http.get(`${BASE}/student-groups/:groupId`, () => HttpResponse.json(detail)),
    );
    expect(await fetchStudentGroups()).toEqual([GROUP]);
    expect(await fetchStudentGroup(GROUP_ID)).toEqual(detail);

    server.use(
      http.get(`${BASE}/student-groups/:groupId`, () => HttpResponse.json(GROUP)),
    );
    await expect(fetchStudentGroup(GROUP_ID)).rejects.toBeInstanceOf(
      InvalidResponseError,
    );
  });

  it("создаёт, изменяет и удаляет группу через POST и DELETE", async () => {
    const calls: Array<{ method: string; path: string; body: unknown }> = [];
    const payload = { name: "Группа А", comment: "", student_ids: [PETROV_ID] };
    const detail = { ...GROUP, student_ids: [PETROV_ID] };
    server.use(
      http.post(`${BASE}/student-groups`, async ({ request }) => {
        calls.push({
          method: "POST",
          path: "/student-groups",
          body: await request.json(),
        });
        return HttpResponse.json(detail);
      }),
      http.post(`${BASE}/student-groups/:groupId`, async ({ request }) => {
        calls.push({
          method: "POST",
          path: new URL(request.url).pathname,
          body: await request.json(),
        });
        return HttpResponse.json(detail);
      }),
      http.delete(`${BASE}/student-groups/:groupId`, ({ request }) => {
        calls.push({ method: "DELETE", path: new URL(request.url).pathname, body: null });
        return HttpResponse.json({ status: "ok" });
      }),
    );

    expect(await createStudentGroup(payload)).toEqual(detail);
    expect(await updateStudentGroup(GROUP_ID, payload)).toEqual(detail);
    expect(await deleteStudentGroup(GROUP_ID)).toEqual({ status: "ok" });
    expect(calls).toEqual([
      { method: "POST", path: "/student-groups", body: payload },
      { method: "POST", path: `/student-groups/${GROUP_ID}`, body: payload },
      { method: "DELETE", path: `/student-groups/${GROUP_ID}`, body: null },
    ]);
  });

  it("передаёт detail ошибки 400", async () => {
    server.use(
      http.post(`${BASE}/student-groups`, () =>
        HttpResponse.json(
          { detail: "Группа с таким наименованием уже есть" },
          { status: 400 },
        ),
      ),
    );
    const error = await createStudentGroup({
      name: "Группа А",
      comment: "",
      student_ids: [],
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiClientError);
    expect((error as ApiClientError).detail).toBe(
      "Группа с таким наименованием уже есть",
    );
    expect(errorNotifier).toHaveBeenCalledWith("Группа с таким наименованием уже есть");
  });
});
