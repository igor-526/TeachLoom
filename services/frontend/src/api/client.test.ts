import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/test/msw";
import { apiFetch, ApiClientError } from "./client";
import { setApiNotifier } from "@/lib/notifications";

const BASE = "http://api.test";

describe("apiFetch", () => {
  const error = vi.fn();
  const warning = vi.fn();

  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = BASE;
    setApiNotifier({ error, warning });
    error.mockClear();
    warning.mockClear();
  });

  afterEach(() => {
    setApiNotifier(null);
    delete process.env.NEXT_PUBLIC_API_BASE_URL;
  });

  it("возвращает JSON при успехе", async () => {
    server.use(
      http.get(`${BASE}/ok`, () => HttpResponse.json({ status: "ok" })),
    );
    await expect(apiFetch<{ status: string }>("/ok")).resolves.toEqual({
      status: "ok",
    });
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
});
