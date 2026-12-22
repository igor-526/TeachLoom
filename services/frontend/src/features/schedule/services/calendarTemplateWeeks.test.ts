import { http, HttpResponse, type JsonBodyType } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setApiNotifier } from "@/lib/notifications";
import { server } from "@/test/msw";
import {
  addTemplateWeek,
  clearTemplateWeek,
  deleteTemplateWeek,
  duplicateTemplateWeek,
  fetchTemplateWeeks,
  resolveTemplateWeek,
  swapTemplateWeeks,
} from "./calendarTemplateWeeks";
import { InvalidResponseError } from "./calendarWorkspaces";


const BASE = "http://api.test";

type SeenRequest = { method: string; path: string; body?: unknown };

function record(seen: SeenRequest[], response: JsonBodyType) {
  return async ({ request }: { request: Request }) => {
    const url = new URL(request.url);
    const text = await request.text();
    seen.push({
      method: request.method,
      path: url.pathname,
      body: text ? (JSON.parse(text) as unknown) : undefined,
    });
    return HttpResponse.json(response);
  };
}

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


const W1 = { id: "w1", template_id: "tpl", position: 1 };
const W2 = { id: "w2", template_id: "tpl", position: 2 };

describe("calendarTemplateWeeks service", () => {
  it("неделя по номеру из адреса, неизвестный номер — первая", () => {
    expect(resolveTemplateWeek([W1, W2], 2)).toBe(W2);
    expect(resolveTemplateWeek([W1, W2], 9)).toBe(W1);
    expect(resolveTemplateWeek([W1, W2], null)).toBe(W1);
    expect(resolveTemplateWeek([], 1)).toBeNull();
  });

  it("пути списка и пяти действий с неделями", async () => {
    const seen: SeenRequest[] = [];
    const ok = { status: "ok" };
    server.use(
      http.get(`${BASE}/calendar-templates/:id/weeks`, record(seen, [W1, W2])),
      http.post(`${BASE}/calendar-templates/:id/weeks`, record(seen, { ...W2, id: "w3", position: 3 })),
      http.post(`${BASE}/calendar-template-weeks/:id/duplicate`, record(seen, { ...W2, id: "w4" })),
      http.post(`${BASE}/calendar-template-weeks/:id/clear`, record(seen, ok)),
      http.post(`${BASE}/calendar-template-weeks/:id/swap`, record(seen, ok)),
      http.delete(`${BASE}/calendar-template-weeks/:id`, record(seen, ok)),
    );

    await expect(fetchTemplateWeeks("tpl")).resolves.toEqual([W1, W2]);
    await expect(addTemplateWeek("tpl")).resolves.toMatchObject({ id: "w3", position: 3 });
    await expect(duplicateTemplateWeek("w1")).resolves.toMatchObject({ id: "w4", position: 2 });
    await expect(clearTemplateWeek("w1")).resolves.toEqual(ok);
    await expect(swapTemplateWeeks("w1", "w2")).resolves.toEqual(ok);
    await expect(deleteTemplateWeek("w2")).resolves.toEqual(ok);
    expect(seen).toEqual([
      { method: "GET", path: "/calendar-templates/tpl/weeks", body: undefined },
      { method: "POST", path: "/calendar-templates/tpl/weeks", body: undefined },
      { method: "POST", path: "/calendar-template-weeks/w1/duplicate", body: undefined },
      { method: "POST", path: "/calendar-template-weeks/w1/clear", body: undefined },
      { method: "POST", path: "/calendar-template-weeks/w1/swap", body: { other_week_id: "w2" } },
      { method: "DELETE", path: "/calendar-template-weeks/w2", body: undefined },
    ]);
  });

  it("отклоняет неделю без положительной позиции", async () => {
    server.use(
      http.get(`${BASE}/calendar-templates/:id/weeks`, () =>
        HttpResponse.json([{ ...W1, position: 0 }]),
      ),
    );
    await expect(fetchTemplateWeeks("tpl")).rejects.toBeInstanceOf(InvalidResponseError);
    expect(errorNotifier).toHaveBeenCalledTimes(1);
  });
});
