import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { settings, status } from "@/test/calendarStatuses";
import { server } from "@/test/msw";
import { moveStatusIds, reorderCalendarStatuses } from "./calendarStatuses";

const BASE = "http://api.test";
const statuses = ["a", "b", "c"].map((name, index) => ({
  ...status,
  id: `00000000-0000-4000-8000-00000000002${index}`,
  name,
}));

describe("порядок статусов", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = BASE;
  });

  afterEach(() => {
    delete process.env.NEXT_PUBLIC_API_BASE_URL;
  });

  it("переносит статус и не меняет порядок на прежнем месте и за краями списка", () => {
    const [a, b, c] = statuses.map(({ id }) => id);
    expect(moveStatusIds(statuses, 0, 2)).toEqual([b, c, a]);
    expect(moveStatusIds(statuses, 2, 0)).toEqual([c, a, b]);
    expect(moveStatusIds(statuses, 1, 1)).toBeNull();
    expect(moveStatusIds(statuses, 0, -1)).toBeNull();
    expect(moveStatusIds(statuses, 2, 3)).toBeNull();
  });

  it("отправляет полный список UUID и проверяет ответ Zod", async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post(`${BASE}/user-settings/${settings.id}/calendar-statuses/order`, async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json({ ...settings, statuses: [...statuses].reverse() });
      }, { once: true }),
      http.post(`${BASE}/user-settings/${settings.id}/calendar-statuses/order`, () =>
        HttpResponse.json({ ...settings, statuses: [{ ...status, color: "gray" }] })),
    );
    const ids = [...statuses].reverse().map(({ id }) => id);
    const data = await reorderCalendarStatuses(settings.id, ids);
    expect(bodies).toEqual([{ ids }]);
    expect(data.statuses.map(({ id }) => id)).toEqual(ids);
    await expect(reorderCalendarStatuses(settings.id, ids)).rejects.toThrow();
  });
});
