import { act, renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setApiNotifier } from "@/lib/notifications";
import { server } from "@/test/msw";
import { useGroupMembers } from "./useGroupMembers";
import { useStudentEditor } from "./useStudentEditor";
import { useStudentGroupEditor } from "./useStudentGroupEditor";
import { STUDENTS_SEARCH_DEBOUNCE_MS, useStudentsTree } from "./useStudentsTree";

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
  comment: "",
};
const GROUP = { id: GROUP_ID, name: "Группа А", comment: "" };
const TREE = [{ group_id: null, name: "Без группы", students: [IVANOV, PETROV] }];

describe("students hooks", () => {
  const errorNotifier = vi.fn();
  const warningNotifier = vi.fn();

  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = BASE;
    setApiNotifier({ error: errorNotifier, warning: warningNotifier });
  });

  afterEach(() => {
    setApiNotifier(null);
    delete process.env.NEXT_PUBLIC_API_BASE_URL;
  });

  it("useStudentsTree передаёт search после debounce, сбрасывает и перезапрашивает", async () => {
    const searches: string[] = [];
    server.use(
      http.get(`${BASE}/students/tree`, ({ request }) => {
        searches.push(new URL(request.url).searchParams.get("search") ?? "");
        return HttpResponse.json(TREE);
      }),
    );

    const { result } = renderHook(() => useStudentsTree());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.sections).toEqual(TREE);
    expect(searches).toEqual([""]);

    const startedAt = Date.now();
    act(() => {
      result.current.setSearch("иван");
    });
    expect(result.current.appliedSearch).toBe("");
    await waitFor(() => expect(result.current.appliedSearch).toBe("иван"));
    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(STUDENTS_SEARCH_DEBOUNCE_MS - 20);
    await waitFor(() => expect(searches).toEqual(["", "иван"]));

    act(() => {
      result.current.reload();
    });
    await waitFor(() => expect(searches).toEqual(["", "иван", "иван"]));

    act(() => {
      result.current.reset();
    });
    expect(result.current.search).toBe("");
    await waitFor(() => expect(searches).toEqual(["", "иван", "иван", ""]));
    await waitFor(() => expect(result.current.loading).toBe(false));
  });

  it("useStudentsTree возвращает detail ошибки", async () => {
    server.use(
      http.get(`${BASE}/students/tree`, () =>
        HttpResponse.json({ detail: "Строка поиска слишком длинная" }, { status: 400 }),
      ),
    );
    const { result } = renderHook(() => useStudentsTree());
    await waitFor(() =>
      expect(result.current.error).toBe("Строка поиска слишком длинная"),
    );
    expect(result.current.sections).toEqual([]);
  });

  it("useStudentEditor загружает карточку и группы, сохраняет и удаляет", async () => {
    const calls: string[] = [];
    server.use(
      http.get(`${BASE}/students/:studentId`, () =>
        HttpResponse.json({ ...IVANOV, group_ids: [GROUP_ID] }),
      ),
      http.get(`${BASE}/student-groups`, () => HttpResponse.json([GROUP])),
      http.post(`${BASE}/students`, async ({ request }) => {
        calls.push(`POST /students ${JSON.stringify(await request.json())}`);
        return HttpResponse.json({ ...IVANOV, group_ids: [] });
      }),
      http.post(`${BASE}/students/:studentId`, ({ params }) => {
        calls.push(`POST /students/${String(params.studentId)}`);
        return HttpResponse.json({ ...IVANOV, group_ids: [] });
      }),
      http.delete(`${BASE}/students/:studentId`, ({ params }) => {
        calls.push(`DELETE /students/${String(params.studentId)}`);
        return HttpResponse.json({ status: "ok" });
      }),
    );

    const values = {
      last_name: "Иванов",
      first_name: "Иван",
      middle_name: "",
      comment: "",
      group_ids: [],
    };

    const created = renderHook(() => useStudentEditor(null, 1));
    await waitFor(() => expect(created.result.current.loading).toBe(false));
    expect(created.result.current.student).toBeNull();
    expect(created.result.current.groups).toEqual([GROUP]);
    await created.result.current.save(values);
    await created.result.current.remove();

    const edited = renderHook(() => useStudentEditor(IVANOV_ID, 1));
    await waitFor(() => expect(edited.result.current.loading).toBe(false));
    expect(edited.result.current.student?.group_ids).toEqual([GROUP_ID]);
    await edited.result.current.save(values);
    await edited.result.current.remove();

    expect(calls).toEqual([
      `POST /students ${JSON.stringify(values)}`,
      `POST /students/${IVANOV_ID}`,
      `DELETE /students/${IVANOV_ID}`,
    ]);
  });

  it("useStudentEditor отмечает удалённого ученика как не найденного", async () => {
    server.use(
      http.get(`${BASE}/students/:studentId`, () =>
        HttpResponse.json({ detail: "Ученик не найден" }, { status: 404 }),
      ),
      http.get(`${BASE}/student-groups`, () => HttpResponse.json([GROUP])),
    );
    const { result } = renderHook(() => useStudentEditor(IVANOV_ID, 1));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.notFound).toBe(true);
    expect(result.current.error).toBe("Ученик не найден");
  });

  it("useStudentGroupEditor загружает группу и учеников, сохраняет и удаляет", async () => {
    const calls: string[] = [];
    server.use(
      http.get(`${BASE}/student-groups/:groupId`, () =>
        HttpResponse.json({ ...GROUP, student_ids: [IVANOV_ID] }),
      ),
      http.get(`${BASE}/students`, () => HttpResponse.json([IVANOV, PETROV])),
      http.post(`${BASE}/student-groups`, () => {
        calls.push("POST /student-groups");
        return HttpResponse.json({ ...GROUP, student_ids: [] });
      }),
      http.post(`${BASE}/student-groups/:groupId`, ({ params }) => {
        calls.push(`POST /student-groups/${String(params.groupId)}`);
        return HttpResponse.json({ ...GROUP, student_ids: [] });
      }),
      http.delete(`${BASE}/student-groups/:groupId`, ({ params }) => {
        calls.push(`DELETE /student-groups/${String(params.groupId)}`);
        return HttpResponse.json({ status: "ok" });
      }),
    );
    const payload = { name: "Группа А", comment: "", student_ids: [] };

    const created = renderHook(() => useStudentGroupEditor(null, 1));
    await waitFor(() => expect(created.result.current.loading).toBe(false));
    expect(created.result.current.group).toBeNull();
    expect(created.result.current.students).toEqual([IVANOV, PETROV]);
    await created.result.current.save(payload);
    await created.result.current.remove();

    const edited = renderHook(() => useStudentGroupEditor(GROUP_ID, 1));
    await waitFor(() => expect(edited.result.current.loading).toBe(false));
    expect(edited.result.current.group?.student_ids).toEqual([IVANOV_ID]);
    await edited.result.current.save(payload);
    await edited.result.current.remove();

    expect(calls).toEqual([
      "POST /student-groups",
      `POST /student-groups/${GROUP_ID}`,
      `DELETE /student-groups/${GROUP_ID}`,
    ]);
  });

  it("useStudentGroupEditor отмечает удалённую группу как не найденную", async () => {
    server.use(
      http.get(`${BASE}/student-groups/:groupId`, () =>
        HttpResponse.json({ detail: "Группа не найдена" }, { status: 404 }),
      ),
      http.get(`${BASE}/students`, () => HttpResponse.json([])),
    );
    const { result } = renderHook(() => useStudentGroupEditor(GROUP_ID, 1));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.notFound).toBe(true);
    expect(result.current.error).toBe("Группа не найдена");
  });

  it("useGroupMembers переносит кнопкой и перетаскиванием, фильтрует обе панели", () => {
    const { result } = renderHook(() => useGroupMembers([IVANOV, PETROV], [IVANOV_ID]));
    expect(result.current.inGroup).toEqual([IVANOV]);
    expect(result.current.outGroup).toEqual([PETROV]);

    act(() => {
      result.current.move(PETROV_ID, "in");
    });
    expect(result.current.studentIds()).toEqual([IVANOV_ID, PETROV_ID]);
    expect(result.current.inCount).toBe(2);

    act(() => {
      result.current.move(PETROV_ID, "in");
    });
    expect(result.current.inCount).toBe(2);

    act(() => {
      result.current.startDrag(IVANOV_ID);
    });
    expect(result.current.draggingId).toBe(IVANOV_ID);
    expect(result.current.draggingFrom).toBe("in");
    act(() => {
      result.current.dropOn("out");
    });
    expect(result.current.draggingId).toBeNull();
    expect(result.current.draggingFrom).toBeNull();
    expect(result.current.studentIds()).toEqual([PETROV_ID]);

    act(() => {
      result.current.dropOn("in");
      result.current.startDrag(PETROV_ID);
      result.current.endDrag();
    });
    expect(result.current.draggingId).toBeNull();
    expect(result.current.studentIds()).toEqual([PETROV_ID]);

    act(() => {
      result.current.setSearch("иванов");
    });
    expect(result.current.inGroup).toEqual([]);
    expect(result.current.outGroup).toEqual([IVANOV]);
    expect(result.current.inCount).toBe(1);
    expect(result.current.outCount).toBe(1);
  });
});
