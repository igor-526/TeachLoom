import { settings } from "@/test/calendarStatuses";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setApiNotifier } from "@/lib/notifications";
import { server } from "@/test/msw";
import { INVALID_RESPONSE_MESSAGE, InvalidResponseError } from "./calendarWorkspaces";
import {
  DELETED_GROUP_LABEL,
  DELETED_STUDENT_LABEL,
  buildWeekCalendarEvents,
  fetchScheduleParticipants,
  formatEventParticipant,
} from "./participants";

const BASE = "http://api.test";
const IVANOV = {
  id: "11111111-1111-4111-8111-111111111111",
  last_name: "Иванов",
  first_name: "Иван",
  middle_name: "Петрович",
  comment: "",
};
const GROUP = { id: "33333333-3333-4333-8333-333333333333", name: "Английский A1", comment: "" };
const PARTICIPANTS = { students: [IVANOV], groups: [GROUP] };
const MISSING = "99999999-9999-4999-8999-999999999999";

describe("participants service", () => {
  const errorNotifier = vi.fn();

  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = BASE;
    setApiNotifier({ error: errorNotifier, warning: vi.fn() });
  });

  afterEach(() => {
    setApiNotifier(null);
    delete process.env.NEXT_PUBLIC_API_BASE_URL;
    vi.clearAllMocks();
  });

  it("загружает активных учеников и группы", async () => {
    const paths: string[] = [];
    server.use(
      http.get(`${BASE}/students`, ({ request }) => {
        paths.push(new URL(request.url).pathname);
        return HttpResponse.json([IVANOV]);
      }),
      http.get(`${BASE}/student-groups`, ({ request }) => {
        paths.push(new URL(request.url).pathname);
        return HttpResponse.json([GROUP]);
      }),
    );

    await expect(fetchScheduleParticipants()).resolves.toEqual(PARTICIPANTS);
    expect(paths.sort()).toEqual(["/student-groups", "/students"]);
  });

  it.each([
    ["ученики", [{ id: IVANOV.id }], [GROUP]],
    ["группы", [IVANOV], [{ id: GROUP.id, name: null }]],
  ])("отклоняет неверный ответ (%s) через Zod", async (_name, students, groups) => {
    server.use(
      http.get(`${BASE}/students`, () => HttpResponse.json(students)),
      http.get(`${BASE}/student-groups`, () => HttpResponse.json(groups)),
    );

    const error = await fetchScheduleParticipants().catch((err: unknown) => err);
    expect(error).toBeInstanceOf(InvalidResponseError);
    expect(errorNotifier).toHaveBeenCalledWith(INVALID_RESPONSE_MESSAGE);
  });

  it("подписывает занятие ФИО ученика или наименованием группы", () => {
    expect(formatEventParticipant({ student_id: IVANOV.id, group_id: null }, PARTICIPANTS)).toBe(
      "Иванов Иван П.",
    );
    expect(formatEventParticipant({ student_id: null, group_id: GROUP.id }, PARTICIPANTS)).toBe(
      "Английский A1",
    );
  });

  it("удалённые ученик и группа — «Ученик удалён» / «Группа удалена»", () => {
    expect(formatEventParticipant({ student_id: MISSING, group_id: null }, PARTICIPANTS)).toBe(
      DELETED_STUDENT_LABEL,
    );
    expect(formatEventParticipant({ student_id: null, group_id: MISSING }, PARTICIPANTS)).toBe(
      DELETED_GROUP_LABEL,
    );
    expect(DELETED_STUDENT_LABEL).toBe("Ученик удалён");
    expect(DELETED_GROUP_LABEL).toBe("Группа удалена");
  });

  it("строит занятия календаря с датами из ISO", () => {
    const events = buildWeekCalendarEvents(
      [
        {
          id: "e1",
          workspace_id: "w",
          status_id: null,
          comment: null,
          student_id: IVANOV.id,
          group_id: null,
          starts_at: "2026-12-22T07:00:00Z",
          ends_at: "2026-12-22T08:00:00Z",
        },
      ],
      PARTICIPANTS,
      settings,
    );
    expect(events).toEqual([
      {
        id: "e1",
        title: "Иванов Иван П.",
        comment: null,
        status: { name: null, color: "#475569", contrastColor: "#FFFFFF" },
        start: new Date("2026-12-22T07:00:00Z"),
        end: new Date("2026-12-22T08:00:00Z"),
      },
    ]);
  });
});
