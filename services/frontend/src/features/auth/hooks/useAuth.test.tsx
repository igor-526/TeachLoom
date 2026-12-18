import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { notifyUnauthorized } from "@/lib/authEvents";
import { server } from "@/test/msw";
import { INVALID_AUTH_RESPONSE_MESSAGE } from "../services/auth";
import { AuthProvider, useAuth } from "./useAuth";

const BASE = "http://api.test";

function wrapper({ children }: { children: ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}

describe("useAuth", () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = BASE;
  });

  afterEach(() => {
    delete process.env.NEXT_PUBLIC_API_BASE_URL;
  });

  it("выбрасывает ошибку при вызове вне AuthProvider", () => {
    expect(() => renderHook(() => useAuth())).toThrow(
      "useAuth должен использоваться внутри AuthProvider",
    );
  });

  it("при отключённой защите сразу переводит в authenticated без refresh", async () => {
    let refreshCalls = 0;
    server.use(
      http.get(`${BASE}/auth/status`, () =>
        HttpResponse.json({ enabled: false, authenticated: true }),
      ),
      http.post(`${BASE}/auth/refresh`, () => {
        refreshCalls += 1;
        return HttpResponse.json({ status: "ok" });
      }),
    );

    const { result } = renderHook(() => useAuth(), { wrapper });
    expect(result.current.phase).toBe("loading");

    await waitFor(() => {
      expect(result.current.phase).toBe("authenticated");
    });
    expect(result.current.enabled).toBe(false);
    expect(refreshCalls).toBe(0);
  });

  it("при enabled && !authenticated выполняет однократный silent refresh и восстанавливает сессию", async () => {
    let refreshCalls = 0;
    server.use(
      http.get(`${BASE}/auth/status`, () =>
        HttpResponse.json({ enabled: true, authenticated: false }),
      ),
      http.post(`${BASE}/auth/refresh`, () => {
        refreshCalls += 1;
        return HttpResponse.json({ status: "ok" });
      }),
    );

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => {
      expect(result.current.phase).toBe("authenticated");
    });
    expect(result.current.enabled).toBe(true);
    expect(refreshCalls).toBe(1);
  });

  it("при неудачном silent refresh переводит в unauthenticated", async () => {
    server.use(
      http.get(`${BASE}/auth/status`, () =>
        HttpResponse.json({ enabled: true, authenticated: false }),
      ),
      http.post(`${BASE}/auth/refresh`, () =>
        HttpResponse.json(
          { detail: "Требуется авторизация" },
          { status: 401 },
        ),
      ),
    );

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => {
      expect(result.current.phase).toBe("unauthenticated");
    });
    expect(result.current.enabled).toBe(true);
  });

  it("fail-closed при ошибке и невалидном ответе /auth/status, retry повторяет запрос", async () => {
    let calls = 0;
    server.use(
      http.get(`${BASE}/auth/status`, () => {
        calls += 1;
        if (calls === 1) {
          return HttpResponse.json(
            { detail: "Сервис недоступен" },
            { status: 500 },
          );
        }
        if (calls === 2) {
          return HttpResponse.json({ broken: true });
        }
        return HttpResponse.json({ enabled: true, authenticated: true });
      }),
    );

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => {
      expect(result.current.phase).toBe("error");
    });
    expect(result.current.error).toBe("Сервис недоступен");

    act(() => {
      result.current.retry();
    });
    await waitFor(() => {
      expect(result.current.error).toBe(INVALID_AUTH_RESPONSE_MESSAGE);
    });
    expect(result.current.phase).toBe("error");

    act(() => {
      result.current.retry();
    });
    await waitFor(() => {
      expect(result.current.phase).toBe("authenticated");
    });
    expect(result.current.error).toBeNull();
    expect(calls).toBe(3);
  });

  it("реагирует на notifyUnauthorized, login и logout", async () => {
    let logoutCalls = 0;
    server.use(
      http.get(`${BASE}/auth/status`, () =>
        HttpResponse.json({ enabled: true, authenticated: true }),
      ),
      http.post(`${BASE}/auth/login`, () =>
        HttpResponse.json({ status: "ok" }),
      ),
      http.post(`${BASE}/auth/logout`, () => {
        logoutCalls += 1;
        return HttpResponse.json({ status: "ok" });
      }),
    );

    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => {
      expect(result.current.phase).toBe("authenticated");
    });

    act(() => {
      notifyUnauthorized();
    });
    expect(result.current.phase).toBe("unauthenticated");

    await act(async () => {
      await result.current.login("secret");
    });
    expect(result.current.phase).toBe("authenticated");

    await act(async () => {
      await result.current.logout();
    });
    expect(logoutCalls).toBe(1);
    expect(result.current.phase).toBe("unauthenticated");
  });
});
