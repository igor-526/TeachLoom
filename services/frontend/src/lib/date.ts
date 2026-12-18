const MS_PER_DAY = 24 * 60 * 60 * 1000;

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function formatDateTime(value: string, now: Date = new Date()): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  // Сравниваем календарные дни в локальном часовом поясе через UTC-полночь локальных дат,
  // чтобы избежать смещения на ±1 день при переходе на летнее/зимнее время (DST).
  const parsedDayUtc = Date.UTC(
    parsed.getFullYear(),
    parsed.getMonth(),
    parsed.getDate(),
  );
  const nowDayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = (parsedDayUtc - nowDayUtc) / MS_PER_DAY;
  const time = `${pad2(parsed.getHours())}:${pad2(parsed.getMinutes())}`;

  if (diffDays === 0) {
    return `Сегодня в ${time}`;
  }
  if (diffDays === -1) {
    return `Вчера в ${time}`;
  }
  if (diffDays === 1) {
    return `Завтра в ${time}`;
  }

  const day = pad2(parsed.getDate());
  const month = pad2(parsed.getMonth() + 1);
  return `${day}.${month}.${parsed.getFullYear()} ${time}`;
}
