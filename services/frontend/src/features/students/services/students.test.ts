import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "@/api";
import { setApiNotifier } from "@/lib/notifications";
import { server } from "@/test/msw";
import {
  INVALID_RESPONSE_MESSAGE,
  InvalidResponseError,
  buildStudentsTreeRows,
  createStudent,
  deleteStudent,
  fetchStudent,
  fetchStudents,
  fetchStudentsTree,
  formatStudentName,
  isNotFoundError,
  matchesStudentSearch,
  resolveStudentsErrorMessage,
  updateStudent,
  validateStudentForm,
} from "./students";

const BASE = "http://api.test";
const IVANOV_ID = "11111111-1111-4111-8111-111111111111";
const PETROV_ID = "22222222-2222-4222-8222-222222222222";
const GROUP_ID = "33333333-3333-4333-8333-333333333333";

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
  comment: "Новичок",
};

const TREE = [
  { group_id: null, name: "Без группы", students: [PETROV] },
  { group_id: GROUP_ID, name: "A", students: [IVANOV, PETROV] },
];

const PAYLOAD = {
  last_name: "Иванов",
  first_name: "Иван",
  middle_name: "",
  comment: "",
  group_ids: [GROUP_ID],
};

function person(lastName: string, firstName: string, middleName = "") {
  return { last_name: lastName, first_name: firstName, middle_name: middleName };
}

describe("students service", () => {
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

  it("formatStudentName сокращает отчество до инициала", () => {
    expect(formatStudentName(IVANOV)).toBe("Иванов Иван П.");
    expect(formatStudentName(PETROV)).toBe("Петров Пётр");
    expect(formatStudentName(person("Сидоров", "Сидор", "  "))).toBe("Сидоров Сидор");
  });

  it("formatStudentName без фамилии начинается с имени", () => {
    expect(formatStudentName(person("", "Мария", "Ивановна"))).toBe("Мария И.");
    expect(formatStudentName(person("", "Мария"))).toBe("Мария");
  });

  it("matchesStudentSearch совпадает с примерами backend", () => {
    const ivanov = person("Иванов", "Иван", "Петрович");
    expect(matchesStudentSearch(ivanov, "")).toBe(true);
    expect(matchesStudentSearch(ivanov, "   ")).toBe(true);
    expect(matchesStudentSearch(ivanov, "иванов ив")).toBe(true);
    expect(matchesStudentSearch(ivanov, "  ИВАН   петр ")).toBe(true);
    expect(matchesStudentSearch(ivanov, "петр")).toBe(true);
    expect(matchesStudentSearch(ivanov, "иванов сидор")).toBe(false);

    const elkin = person("Елкин", "Егор");
    const yolkina = person("Ёлкина", "Ева");
    expect(matchesStudentSearch(elkin, "елкин")).toBe(true);
    expect(matchesStudentSearch(yolkina, "елкин")).toBe(true);
    expect(matchesStudentSearch(elkin, "ЁЛКИНА")).toBe(false);
    expect(matchesStudentSearch(yolkina, "ЁЛКИНА")).toBe(true);
  });

  it("validateStudentForm проверяет обязательные поля и длины", () => {
    expect(
      validateStudentForm({ ...PAYLOAD, last_name: "  ", first_name: "" }),
    ).toEqual({
      ok: false,
      errors: { first_name: "Введите имя" },
    });
    expect(validateStudentForm({ ...PAYLOAD, last_name: "  " })).toEqual({
      ok: true,
      values: { ...PAYLOAD, last_name: "" },
    });

    const tooLong = validateStudentForm({
      ...PAYLOAD,
      last_name: "Ф".repeat(101),
      middle_name: "О".repeat(101),
      comment: "К".repeat(1001),
    });
    expect(tooLong.ok ? [] : Object.keys(tooLong.errors).sort()).toEqual([
      "comment",
      "last_name",
      "middle_name",
    ]);

    expect(
      validateStudentForm({
        ...PAYLOAD,
        last_name: ` ${"Ф".repeat(100)} `,
        first_name: " Иван ",
        comment: "К".repeat(1000),
      }),
    ).toEqual({
      ok: true,
      values: {
        ...PAYLOAD,
        last_name: "Ф".repeat(100),
        comment: "К".repeat(1000),
      },
    });
  });

  it("buildStudentsTreeRows сохраняет порядок ответа и повторяет ученика по секциям", () => {
    const rows = buildStudentsTreeRows(TREE);
    expect(rows.map((row) => row.key)).toEqual([
      "group:ungrouped",
      `ungrouped:${PETROV_ID}`,
      `group:${GROUP_ID}`,
      `${GROUP_ID}:${IVANOV_ID}`,
      `${GROUP_ID}:${PETROV_ID}`,
    ]);
    expect(rows[0]).toMatchObject({ kind: "group", groupId: null, count: 1 });
    expect(rows[2]).toMatchObject({ kind: "group", groupId: GROUP_ID, count: 2 });
    expect(buildStudentsTreeRows([])).toEqual([]);
  });

  it("fetchStudentsTree передаёт search только непустым", async () => {
    const searches: string[] = [];
    server.use(
      http.get(`${BASE}/students/tree`, ({ request }) => {
        searches.push(new URL(request.url).search);
        return HttpResponse.json(TREE);
      }),
    );

    expect(await fetchStudentsTree("")).toEqual(TREE);
    await fetchStudentsTree("   ");
    await fetchStudentsTree(" иванов ");

    expect(searches).toEqual(["", "", `?search=${encodeURIComponent("иванов")}`]);
  });

  it("разбирает список и карточку ученика", async () => {
    const detail = { ...IVANOV, group_ids: [GROUP_ID] };
    let requestedPath = "";
    server.use(
      http.get(`${BASE}/students`, () => HttpResponse.json([IVANOV, PETROV])),
      http.get(`${BASE}/students/:studentId`, ({ request }) => {
        requestedPath = new URL(request.url).pathname;
        return HttpResponse.json(detail);
      }),
    );

    expect(await fetchStudents()).toEqual([IVANOV, PETROV]);
    expect(await fetchStudent(IVANOV_ID)).toEqual(detail);
    expect(requestedPath).toBe(`/students/${IVANOV_ID}`);
  });

  it("отклоняет некорректный ответ через Zod", async () => {
    server.use(
      http.get(`${BASE}/students/tree`, () =>
        HttpResponse.json([{ group_id: 5, name: "A", students: [] }]),
      ),
      http.get(`${BASE}/students`, () =>
        HttpResponse.json([{ ...IVANOV, middle_name: null }]),
      ),
      http.get(`${BASE}/students/:studentId`, () => HttpResponse.json(IVANOV)),
      http.delete(`${BASE}/students/:studentId`, () =>
        HttpResponse.json({ status: "deleted" }),
      ),
    );

    await expect(fetchStudentsTree("")).rejects.toBeInstanceOf(InvalidResponseError);
    await expect(fetchStudents()).rejects.toBeInstanceOf(InvalidResponseError);
    await expect(fetchStudent(IVANOV_ID)).rejects.toBeInstanceOf(InvalidResponseError);
    await expect(deleteStudent(IVANOV_ID)).rejects.toBeInstanceOf(InvalidResponseError);
    expect(errorNotifier).toHaveBeenCalledWith(INVALID_RESPONSE_MESSAGE);
  });

  it("createStudent, updateStudent и deleteStudent отправляют POST и DELETE", async () => {
    const calls: Array<{ method: string; path: string; body: unknown }> = [];
    const detail = { ...IVANOV, group_ids: [GROUP_ID] };
    server.use(
      http.post(`${BASE}/students`, async ({ request }) => {
        calls.push({ method: "POST", path: "/students", body: await request.json() });
        return HttpResponse.json(detail);
      }),
      http.post(`${BASE}/students/:studentId`, async ({ request }) => {
        calls.push({
          method: "POST",
          path: new URL(request.url).pathname,
          body: await request.json(),
        });
        return HttpResponse.json(detail);
      }),
      http.delete(`${BASE}/students/:studentId`, ({ request }) => {
        calls.push({ method: "DELETE", path: new URL(request.url).pathname, body: null });
        return HttpResponse.json({ status: "ok" });
      }),
    );

    expect(await createStudent(PAYLOAD)).toEqual(detail);
    expect(await updateStudent(IVANOV_ID, PAYLOAD)).toEqual(detail);
    expect(await deleteStudent(IVANOV_ID)).toEqual({ status: "ok" });
    expect(calls).toEqual([
      { method: "POST", path: "/students", body: PAYLOAD },
      { method: "POST", path: `/students/${IVANOV_ID}`, body: PAYLOAD },
      { method: "DELETE", path: `/students/${IVANOV_ID}`, body: null },
    ]);
  });

  it("передаёт detail ошибок 404 и 400", async () => {
    server.use(
      http.get(`${BASE}/students/:studentId`, () =>
        HttpResponse.json({ detail: "Ученик не найден" }, { status: 404 }),
      ),
      http.post(`${BASE}/students`, () =>
        HttpResponse.json({ detail: "Группа не найдена" }, { status: 400 }),
      ),
    );

    const notFound = await fetchStudent(IVANOV_ID).catch((e: unknown) => e);
    expect(notFound).toBeInstanceOf(ApiClientError);
    expect(isNotFoundError(notFound)).toBe(true);
    expect(resolveStudentsErrorMessage(notFound)).toBe("Ученик не найден");

    const badRequest = await createStudent(PAYLOAD).catch((e: unknown) => e);
    expect(isNotFoundError(badRequest)).toBe(false);
    expect(resolveStudentsErrorMessage(badRequest)).toBe("Группа не найдена");
    expect(resolveStudentsErrorMessage(new InvalidResponseError())).toBe(
      INVALID_RESPONSE_MESSAGE,
    );
    expect(resolveStudentsErrorMessage(new TypeError("offline"))).toMatch(
      "Не удалось загрузить данные",
    );
  });
});
