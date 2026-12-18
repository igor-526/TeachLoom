import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { ApiClientError } from "@/api";
import { setApiNotifier } from "@/lib/notifications";
import { server } from "@/test/msw";
import {
  fetchAuthStatus,
  INVALID_AUTH_RESPONSE_MESSAGE,
  InvalidAuthResponseError,
  loginTeacher,
  logoutTeacher,
  refreshTeacherSession,
} from "./auth";

const BASE = "http://api.test";

describe("auth service", () => {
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

  it("fetchAuthStatus возвращает валидный статус без уведомлений", async () => {
    server.use(
      http.get(`${BASE}/auth/status`, () =>
        HttpResponse.json({ enabled: true, authenticated: false }),
      ),
    );

    await expect(fetchAuthStatus()).resolves.toEqual({
      enabled: true,
      authenticated: false,
    });
    expect(errorNotifier).not.toHaveBeenCalled();
  });

  it("fetchAuthStatus отклоняет невалидный ответ через Zod", async () => {
    server.use(
      http.get(`${BASE}/auth/status`, () =>
        HttpResponse.json({ authenticated: true }),
      ),
    );

    const err = await fetchAuthStatus().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(InvalidAuthResponseError);
    expect((err as Error).message).toBe(INVALID_AUTH_RESPONSE_MESSAGE);
    expect(errorNotifier).not.toHaveBeenCalled();
  });

  it("loginTeacher отправляет пароль и обрабатывает 401 без refresh и toast", async () => {
    let sentBody: unknown;
    let refreshCalls = 0;

    server.use(
      http.post(`${BASE}/auth/login`, async ({ request }) => {
        sentBody = await request.json();
        return HttpResponse.json({ status: "ok" });
      }),
      http.post(`${BASE}/auth/refresh`, () => {
        refreshCalls += 1;
        return HttpResponse.json({ status: "ok" });
      }),
    );

    await expect(loginTeacher("secret")).resolves.toEqual({ status: "ok" });
    expect(sentBody).toEqual({ password: "secret" });
    expect(refreshCalls).toBe(0);

    server.use(
      http.post(`${BASE}/auth/login`, () =>
        HttpResponse.json({ detail: "Неверный пароль" }, { status: 401 }),
      ),
    );

    const err = await loginTeacher("wrong").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiClientError);
    expect(err).toMatchObject({ status: 401, detail: "Неверный пароль" });
    expect(refreshCalls).toBe(0);
    expect(errorNotifier).not.toHaveBeenCalled();
  });

  it("loginTeacher отклоняет невалидное тело 200", async () => {
    server.use(
      http.post(`${BASE}/auth/login`, () =>
        HttpResponse.json({ status: "unexpected" }),
      ),
    );

    await expect(loginTeacher("secret")).rejects.toBeInstanceOf(
      InvalidAuthResponseError,
    );
  });

  it("refreshTeacherSession возвращает true при 200 и false при 401/ошибке сети", async () => {
    server.use(
      http.post(`${BASE}/auth/refresh`, () =>
        HttpResponse.json({ status: "ok" }),
      ),
    );
    await expect(refreshTeacherSession()).resolves.toBe(true);

    server.use(
      http.post(`${BASE}/auth/refresh`, () =>
        HttpResponse.json(
          { detail: "Требуется авторизация" },
          { status: 401 },
        ),
      ),
    );
    await expect(refreshTeacherSession()).resolves.toBe(false);

    server.use(
      http.post(`${BASE}/auth/refresh`, () => HttpResponse.error()),
    );
    await expect(refreshTeacherSession()).resolves.toBe(false);
  });

  it("logoutTeacher валидирует ответ и не показывает toast", async () => {
    server.use(
      http.post(`${BASE}/auth/logout`, () =>
        HttpResponse.json({ status: "ok" }),
      ),
    );
    await expect(logoutTeacher()).resolves.toEqual({ status: "ok" });

    server.use(
      http.post(`${BASE}/auth/logout`, () => HttpResponse.json({})),
    );
    await expect(logoutTeacher()).rejects.toBeInstanceOf(
      InvalidAuthResponseError,
    );
    expect(errorNotifier).not.toHaveBeenCalled();
  });
});
