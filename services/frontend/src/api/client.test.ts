import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { setUnauthorizedHandler } from "@/lib/authEvents";
import { setApiNotifier } from "@/lib/notifications";
import { server } from "@/test/msw";
import { apiFetch, ApiClientError, attemptAuthRefresh } from "./client";

const BASE = "http://api.test";

describe("apiFetch", () => {
  const error = vi.fn();
  const warning = vi.fn();
  const unauthorized = vi.fn();

  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = BASE;
    setApiNotifier({ error, warning });
    setUnauthorizedHandler(unauthorized);
    error.mockClear();
    warning.mockClear();
    unauthorized.mockClear();
  });

  afterEach(() => {
    setApiNotifier(null);
    setUnauthorizedHandler(null);
    delete process.env.NEXT_PUBLIC_API_BASE_URL;
  });

  it("возвращает JSON при успехе и передаёт credentials: include по умолчанию", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    server.use(
      http.get(`${BASE}/ok`, () => HttpResponse.json({ status: "ok" })),
    );
    try {
      await expect(apiFetch<{ status: string }>("/ok")).resolves.toEqual({
        status: "ok",
      });
      expect(fetchSpy).toHaveBeenCalledWith(
        `${BASE}/ok`,
        expect.objectContaining({ credentials: "include" }),
      );
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("400: detail + error-уведомление", async () => {
    server.use(
      http.get(`${BASE}/bad`, () =>
        HttpResponse.json({ detail: "Плохой запрос" }, { status: 400 }),
      ),
    );
    const err = await apiFetch("/bad").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiClientError);
    expect(err).toMatchObject({ status: 400, detail: "Плохой запрос" });
    expect(error).toHaveBeenCalledWith("Плохой запрос");
    expect(warning).not.toHaveBeenCalled();
  });

  it("500: detail + error-уведомление", async () => {
    server.use(
      http.get(`${BASE}/boom`, () =>
        HttpResponse.json({ detail: "Внутренняя ошибка" }, { status: 500 }),
      ),
    );
    await expect(apiFetch("/boom")).rejects.toMatchObject({
      status: 500,
      detail: "Внутренняя ошибка",
    });
    expect(error).toHaveBeenCalledWith("Внутренняя ошибка");
  });

  it("404: detail + warning-уведомление", async () => {
    server.use(
      http.get(`${BASE}/missing`, () =>
        HttpResponse.json({ detail: "Не найдено" }, { status: 404 }),
      ),
    );
    await expect(apiFetch("/missing")).rejects.toMatchObject({
      status: 404,
      detail: "Не найдено",
    });
    expect(warning).toHaveBeenCalledWith("Не найдено");
    expect(error).not.toHaveBeenCalled();
  });

  it("конкурентные 401 выполняют ровно один POST /auth/refresh и повторяют оба запроса без toast", async () => {
    let refreshed = false;
    let refreshCalls = 0;

    server.use(
      http.get(`${BASE}/first`, () => {
        if (!refreshed) {
          return HttpResponse.json(
            { detail: "Требуется авторизация" },
            { status: 401 },
          );
        }
        return HttpResponse.json({ id: 1 });
      }),
      http.get(`${BASE}/second`, () => {
        if (!refreshed) {
          return HttpResponse.json(
            { detail: "Требуется авторизация" },
            { status: 401 },
          );
        }
        return HttpResponse.json({ id: 2 });
      }),
      http.post(`${BASE}/auth/refresh`, async () => {
        refreshCalls += 1;
        await new Promise((resolve) => setTimeout(resolve, 25));
        refreshed = true;
        return HttpResponse.json({ status: "ok" });
      }),
    );

    const [first, second] = await Promise.all([
      apiFetch<{ id: number }>("/first"),
      apiFetch<{ id: number }>("/second"),
    ]);

    expect(first).toEqual({ id: 1 });
    expect(second).toEqual({ id: 2 });
    expect(refreshCalls).toBe(1);
    expect(error).not.toHaveBeenCalled();
    expect(warning).not.toHaveBeenCalled();
    expect(unauthorized).not.toHaveBeenCalled();
  });

  it("при отказе refresh вызывает notifyUnauthorized и не спамит toast", async () => {
    let refreshCalls = 0;
    server.use(
      http.get(`${BASE}/protected`, () =>
        HttpResponse.json(
          { detail: "Требуется авторизация" },
          { status: 401 },
        ),
      ),
      http.post(`${BASE}/auth/refresh`, () => {
        refreshCalls += 1;
        return HttpResponse.json(
          { detail: "Требуется авторизация" },
          { status: 401 },
        );
      }),
    );

    await expect(apiFetch("/protected")).rejects.toMatchObject({
      status: 401,
      detail: "Требуется авторизация",
    });
    expect(refreshCalls).toBe(1);
    expect(unauthorized).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
    expect(warning).not.toHaveBeenCalled();
  });

  it("при сетевой ошибке refresh возвращает false и не спамит toast", async () => {
    server.use(
      http.get(`${BASE}/protected`, () =>
        HttpResponse.json(
          { detail: "Требуется авторизация" },
          { status: 401 },
        ),
      ),
      http.post(`${BASE}/auth/refresh`, () => HttpResponse.error()),
    );

    await expect(apiFetch("/protected")).rejects.toMatchObject({
      status: 401,
    });
    expect(unauthorized).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
  });

  it.each(["/auth/login", "/auth/refresh", "/auth/logout", "/auth/status"])(
    "не запускает авто-refresh при 401 на %s",
    async (authPath) => {
      let refreshCalls = 0;
      server.use(
        http.all(`${BASE}${authPath}`, () => {
          if (authPath === "/auth/refresh") {
            refreshCalls += 1;
          }
          return HttpResponse.json({ detail: "Отказано" }, { status: 401 });
        }),
        ...(authPath !== "/auth/refresh"
          ? [
              http.post(`${BASE}/auth/refresh`, () => {
                refreshCalls += 1;
                return HttpResponse.json({ status: "ok" });
              }),
            ]
          : []),
      );

      await expect(
        apiFetch(authPath, {
          method: authPath === "/auth/status" ? "GET" : "POST",
          notify: false,
        }),
      ).rejects.toMatchObject({ status: 401, detail: "Отказано" });

      expect(refreshCalls).toBe(authPath === "/auth/refresh" ? 1 : 0);
      expect(unauthorized).not.toHaveBeenCalled();
    },
  );

  it("не зацикливает refresh при повторном 401 и при skipAuthRefresh: true", async () => {
    let refreshCalls = 0;
    let protectedCalls = 0;

    server.use(
      http.get(`${BASE}/still-401`, () => {
        protectedCalls += 1;
        return HttpResponse.json(
          { detail: "Требуется авторизация" },
          { status: 401 },
        );
      }),
      http.post(`${BASE}/auth/refresh`, () => {
        refreshCalls += 1;
        return HttpResponse.json({ status: "ok" });
      }),
    );

    await expect(apiFetch("/still-401")).rejects.toMatchObject({ status: 401 });
    expect(refreshCalls).toBe(1);
    expect(protectedCalls).toBe(2);

    refreshCalls = 0;
    protectedCalls = 0;
    await expect(
      apiFetch("/still-401", { skipAuthRefresh: true, notify: false }),
    ).rejects.toMatchObject({ status: 401 });
    expect(refreshCalls).toBe(0);
    expect(protectedCalls).toBe(1);
  });

  it("attemptAuthRefresh работает в single-flight режиме и сбрасывается после завершения", async () => {
    let calls = 0;
    server.use(
      http.post(`${BASE}/auth/refresh`, async () => {
        calls += 1;
        await new Promise((resolve) => setTimeout(resolve, 15));
        return HttpResponse.json({ status: "ok" });
      }),
    );

    const [a, b] = await Promise.all([
      attemptAuthRefresh(),
      attemptAuthRefresh(),
    ]);
    expect(a).toBe(true);
    expect(b).toBe(true);
    expect(calls).toBe(1);

    const c = await attemptAuthRefresh();
    expect(c).toBe(true);
    expect(calls).toBe(2);
  });
});
