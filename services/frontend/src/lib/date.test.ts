import { describe, expect, it } from "vitest";
import { formatDateTime } from "./date";

function localIso(
  year: number,
  month: number,
  day: number,
  hours: number,
  minutes: number,
): string {
  return new Date(year, month - 1, day, hours, minutes, 0).toISOString();
}

describe("formatDateTime", () => {
  const now = new Date(2026, 11, 18, 15, 30, 0); // 18.12.2026 15:30 local

  it("форматирует сегодня, вчера и завтра с двузначными часами и минутами", () => {
    expect(formatDateTime(localIso(2026, 12, 18, 9, 5), now)).toBe(
      "Сегодня в 09:05",
    );
    expect(formatDateTime(localIso(2026, 12, 17, 23, 59), now)).toBe(
      "Вчера в 23:59",
    );
    expect(formatDateTime(localIso(2026, 12, 19, 0, 0), now)).toBe(
      "Завтра в 00:00",
    );
  });

  it("форматирует даты за пределами соседних дней как dd.mm.yyyy HH:MM без запятой", () => {
    expect(formatDateTime(localIso(2026, 1, 5, 8, 7), now)).toBe(
      "05.01.2026 08:07",
    );
    expect(formatDateTime(localIso(2026, 12, 20, 18, 45), now)).toBe(
      "20.12.2026 18:45",
    );
  });

  it("возвращает исходную строку для некорректной даты", () => {
    expect(formatDateTime("not-a-date", now)).toBe("not-a-date");
    expect(formatDateTime("", now)).toBe("");
  });
});
