import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  computeTimeAxisBounds,
  formatDayHeader,
  formatTimeRange,
  formatWeekLabel,
  formatWeekParam,
  getWeekMonday,
  getWeekRange,
  isWithinOneLocalDay,
  parseWeekParam,
  shiftWeek,
} from "./scheduleWeek";

const HOUR_MS = 60 * 60 * 1000;
const MONDAY = new Date(2026, 11, 21);
const WEEK = getWeekRange(MONDAY);

/** Момент недели 21–27.12.2026 в поясе браузера: `day` — число декабря. */
function at(day: number, time: string): Date {
  const [hours, minutes] = time.split(":").map(Number);
  return new Date(2026, 11, day, hours, minutes);
}

function event(startDay: number, start: string, endDay: number, end: string) {
  return { start: at(startDay, start), end: at(endDay, end) };
}

describe("неделя расписания", () => {
  it("понедельник недели — ISO, неделя с понедельника", () => {
    expect(getWeekMonday(new Date(2026, 11, 22, 15, 30))).toEqual(MONDAY);
    expect(getWeekMonday(new Date(2026, 11, 27, 23, 59))).toEqual(MONDAY);
    expect(getWeekMonday(MONDAY)).toEqual(MONDAY);
    expect(getWeekMonday(new Date(2027, 0, 1))).toEqual(new Date(2026, 11, 28));
  });

  it("разбирает ?week=: вторник → понедельник, мусор → текущая неделя", () => {
    const now = new Date(2027, 0, 6, 12);
    const current = new Date(2027, 0, 4);
    expect(parseWeekParam("2026-12-21", now)).toEqual(MONDAY);
    expect(parseWeekParam("2026-12-22", now)).toEqual(MONDAY);
    expect(parseWeekParam("2026-12-24", now)).toEqual(MONDAY);
    for (const raw of [null, "", "мусор", "2026-02-30", "2026-13-01", "2026-12-1", " 2026-12-21"]) {
      expect(parseWeekParam(raw, now)).toEqual(current);
    }
  });

  it("форматирует параметр, соседние недели, подписи недели и дней", () => {
    expect(formatWeekParam(MONDAY)).toBe("2026-12-21");
    expect(formatWeekParam(shiftWeek(MONDAY, 1))).toBe("2026-12-28");
    expect(formatWeekParam(shiftWeek(MONDAY, -1))).toBe("2026-12-14");
    expect(formatWeekLabel(MONDAY)).toBe("21.12–27.12.2026");
    expect(formatWeekLabel(shiftWeek(MONDAY, 1))).toBe("28.12.2026–03.01.2027");
    expect(formatDayHeader(MONDAY)).toBe("Пн 21.12");
    expect(formatDayHeader(new Date(2026, 11, 27))).toBe("Вс 27.12");
    expect(formatTimeRange(at(22, "10:00"), at(22, "11:05"))).toBe("10:00–11:05");
  });

  it("интервал недели — от понедельника 00:00 до следующего понедельника 00:00", () => {
    expect(WEEK.start).toEqual(MONDAY);
    expect(WEEK.end).toEqual(new Date(2026, 11, 28));
  });

  it("начало и конец занятия — в одном локальном дне, конец в полночь допустим", () => {
    expect(isWithinOneLocalDay(at(22, "10:00"), at(22, "11:00"))).toBe(true);
    expect(isWithinOneLocalDay(at(22, "22:00"), at(23, "00:00"))).toBe(true);
    expect(isWithinOneLocalDay(at(22, "23:00"), at(23, "00:05"))).toBe(false);
    expect(isWithinOneLocalDay(at(22, "11:00"), at(22, "11:00"))).toBe(false);
  });
});

describe("неделя перехода на летнее время (TZ=Europe/Berlin)", () => {
  const originalTz = process.env.TZ;

  beforeAll(() => {
    process.env.TZ = "Europe/Berlin";
  });

  afterAll(() => {
    if (originalTz === undefined) {
      delete process.env.TZ;
    } else {
      process.env.TZ = originalTz;
    }
  });

  it("весенняя неделя длится 167 часов, осенняя — 169", () => {
    const spring = getWeekRange(parseWeekParam("2027-03-24"));
    expect(spring.start.getTimezoneOffset()).toBe(-60);
    expect(spring.end.getTimezoneOffset()).toBe(-120);
    expect(spring.end.getTime() - spring.start.getTime()).toBe(167 * HOUR_MS);
    expect([spring.end.getDate(), spring.end.getHours()]).toEqual([29, 0]);

    const autumn = getWeekRange(parseWeekParam("2026-10-19"));
    expect(autumn.end.getTime() - autumn.start.getTime()).toBe(169 * HOUR_MS);
  });

  it("ось считается по настенным часам в день перехода", () => {
    const week = getWeekRange(new Date(2027, 2, 22));
    const dstDay = {
      start: new Date(2027, 2, 28, 7, 30),
      end: new Date(2027, 2, 28, 19, 15),
    };
    expect(computeTimeAxisBounds([dstDay], week)).toEqual({
      slotMinTime: "07:00:00",
      slotMaxTime: "20:00:00",
    });
  });
});

describe("computeTimeAxisBounds (design D10)", () => {
  it.each([
    ["нет занятий → 09–18", [], "09:00:00", "18:00:00"],
    ["10:00–11:00 → 09–18", [event(22, "10:00", 22, "11:00")], "09:00:00", "18:00:00"],
    ["07:30–08:30 → 07–18", [event(22, "07:30", 22, "08:30")], "07:00:00", "18:00:00"],
    ["17:00–20:15 → 09–21", [event(22, "17:00", 22, "20:15")], "09:00:00", "21:00:00"],
    ["17:00–20:00 → 09–20", [event(22, "17:00", 22, "20:00")], "09:00:00", "20:00:00"],
    [
      "вт 08:30–09:15 и чт 19:00–20:10 → 08–21",
      [event(22, "08:30", 22, "09:15"), event(24, "19:00", 24, "20:10")],
      "08:00:00",
      "21:00:00",
    ],
    ["ср 23:00 – чт 01:00 → 00–24", [event(23, "23:00", 24, "01:00")], "00:00:00", "24:00:00"],
    [
      "вс предыдущей недели 23:00 – пн 01:00 → 00–18",
      [event(20, "23:00", 21, "01:00")],
      "00:00:00",
      "18:00:00",
    ],
    ["22:00–00:00 → 09–24", [event(22, "22:00", 23, "00:00")], "09:00:00", "24:00:00"],
  ])("%s", (_name, events, slotMinTime, slotMaxTime) => {
    expect(computeTimeAxisBounds(events, WEEK)).toEqual({ slotMinTime, slotMaxTime });
  });

  it("не учитывает занятия вне недели и части после её конца", () => {
    expect(
      computeTimeAxisBounds(
        [event(14, "06:00", 14, "07:00"), event(27, "23:00", 28, "02:00")],
        WEEK,
      ),
    ).toEqual({ slotMinTime: "09:00:00", slotMaxTime: "24:00:00" });
    expect(
      computeTimeAxisBounds([event(28, "06:00", 28, "23:00")], WEEK),
    ).toEqual({ slotMinTime: "09:00:00", slotMaxTime: "18:00:00" });
  });
});
