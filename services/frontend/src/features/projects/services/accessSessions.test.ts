import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { formatDateTime } from "@/lib/date";
import { setApiNotifier } from "@/lib/notifications";
import { server } from "@/test/msw";
import type { ProjectAccessSessionsDto } from "@/types/api/accessSession";
import {
  accessRowLabel,
  defaultStatisticsPeriod,
  formatSessionDuration,
  listAccessSessions,
  periodFromDates,
  toGanttBars,
} from "./accessSessions";
import { InvalidResponseError } from "./projects";

const BASE = "http://api.test";

const SESSION = {
  id: "s1",
  started_at: "2026-12-20T10:00:00Z",
  last_seen_at: "2026-12-20T10:30:00Z",
  duration_seconds: 1800,
  first_ip: "10.0.0.1",
  last_ip: "10.0.0.2",
  user_agent: "Mozilla/5.0",
  ping_count: 31,
};

const ROW: ProjectAccessSessionsDto = {
  access_id: "a1",
  access_name: "Группа А",
  access_created_at: "2026-12-18T10:00:00Z",
  sessions: [SESSION],
};

describe("accessSessions service", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = BASE;
    setApiNotifier({ error: vi.fn(), warning: vi.fn() });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    setApiNotifier(null);
    delete process.env.NEXT_PUBLIC_API_BASE_URL;
  });

  it("запрашивает список с from/to в UTC и кодированием имени проекта", async () => {
    const requested: URL[] = [];
    server.use(
      http.get(`${BASE}/projects/:name/access-sessions`, ({ request, params }) => {
        expect(params.name).toBe("demo 1");
        requested.push(new URL(request.url));
        return HttpResponse.json([ROW]);
      }),
    );

    const from = new Date("2026-12-14T21:00:00Z");
    const to = new Date("2026-12-21T21:00:00Z");
    expect(await listAccessSessions("demo 1", from, to)).toEqual([ROW]);

    expect(requested).toHaveLength(1);
    expect(requested[0].pathname).toBe("/projects/demo%201/access-sessions");
    expect(requested[0].searchParams.get("from")).toBe("2026-12-14T21:00:00.000Z");
    expect(requested[0].searchParams.get("to")).toBe("2026-12-21T21:00:00.000Z");
  });

  it("отклоняет ответ без started_at через Zod", async () => {
    const broken: Record<string, unknown> = { ...SESSION };
    delete broken.started_at;
    server.use(
      http.get(`${BASE}/projects/demo/access-sessions`, () =>
        HttpResponse.json([{ ...ROW, sessions: [broken] }]),
      ),
    );

    await expect(
      listAccessSessions("demo", new Date(0), new Date(1000)),
    ).rejects.toBeInstanceOf(InvalidResponseError);
  });

  it("по умолчанию берёт 7 календарных дней, включая текущий", () => {
    const period = defaultStatisticsPeriod(new Date(2026, 11, 21, 15, 30));
    expect(period.from).toEqual(new Date(2026, 11, 15));
    expect(period.to).toEqual(new Date(2026, 11, 22));
  });

  it("строит период по датам с начала первого дня до начала следующего за последним", () => {
    const period = periodFromDates(
      new Date(2026, 11, 1, 13, 0),
      new Date(2026, 11, 3, 9, 0),
    );
    expect(period.from).toEqual(new Date(2026, 11, 1));
    expect(period.to).toEqual(new Date(2026, 11, 4));
  });

  it("форматирует длительность сессии", () => {
    expect(formatSessionDuration(0)).toBe("меньше минуты");
    expect(formatSessionDuration(59)).toBe("меньше минуты");
    expect(formatSessionDuration(60)).toBe("1 мин");
    expect(formatSessionDuration(3900)).toBe("1 ч 5 мин");
  });

  it("подписывает строку наименованием или датой создания ссылки", () => {
    const fallback = `Без названия (${formatDateTime(ROW.access_created_at)})`;
    expect(accessRowLabel(ROW)).toBe("Группа А");
    expect(accessRowLabel({ ...ROW, access_name: null })).toBe(fallback);
    expect(accessRowLabel({ ...ROW, access_name: "  " })).toBe(fallback);
  });

  it("строит полосы с минимальной шириной и обрезкой по периоду", () => {
    const period = {
      from: new Date("2026-12-20T00:00:00Z"),
      to: new Date("2026-12-21T00:00:00Z"),
    };
    const minWidth = (period.to.getTime() - period.from.getTime()) * 0.01;
    const single = {
      ...SESSION,
      id: "s2",
      started_at: "2026-12-20T12:00:00Z",
      last_seen_at: "2026-12-20T12:00:00Z",
      duration_seconds: 0,
    };
    const overflow = {
      ...SESSION,
      id: "s3",
      started_at: "2026-12-19T23:00:00Z",
      last_seen_at: "2026-12-20T01:00:00Z",
    };
    const atEnd = {
      ...SESSION,
      id: "s4",
      started_at: "2026-12-20T23:59:59Z",
      last_seen_at: "2026-12-20T23:59:59Z",
      duration_seconds: 0,
    };

    const bars = toGanttBars(
      [
        { ...ROW, sessions: [SESSION, single] },
        { ...ROW, access_id: "a2", access_name: null, sessions: [overflow, atEnd] },
      ],
      period,
    );

    expect(bars.map((bar) => [bar.key, bar.rowKey])).toEqual([
      ["s1", "a1"],
      ["s2", "a1"],
      ["s3", "a2"],
      ["s4", "a2"],
    ]);
    expect(bars[0].range).toEqual([
      new Date(SESSION.started_at).getTime(),
      new Date(SESSION.last_seen_at).getTime(),
    ]);
    const singleStart = new Date(single.started_at).getTime();
    expect(bars[1].range).toEqual([singleStart, singleStart + minWidth]);
    expect(bars[2].range).toEqual([
      period.from.getTime(),
      new Date(overflow.last_seen_at).getTime(),
    ]);
    expect(bars[3].range).toEqual([period.to.getTime() - minWidth, period.to.getTime()]);
    expect(bars[3].rowLabel).toBe(
      `Без названия (${formatDateTime(ROW.access_created_at)})`,
    );
  });
});
