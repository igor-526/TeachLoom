import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { server } from "@/test/msw";
import { fetchIntegrationToken, issueIntegrationToken, revokeIntegrationToken } from "./integrationToken";

const BASE = "http://api.test";
const url = `${BASE}/auth/integration-token`;
const token = `tl_${"a".repeat(43)}`;
const issuedAt = "2026-12-28T07:00:00Z";

describe("токен MCP", () => {
  const signal = new AbortController().signal;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = BASE;
  });

  afterEach(() => {
    delete process.env.NEXT_PUBLIC_API_BASE_URL;
  });

  it("читает состояние, выпускает и отзывает токен через один адрес", async () => {
    const methods: string[] = [];
    server.use(
      http.get(url, ({ request }) => {
        methods.push(request.method);
        return HttpResponse.json({ configured: true, issued_at: issuedAt });
      }, { once: true }),
      http.get(url, () => HttpResponse.json({ configured: false, issued_at: null })),
      http.post(url, ({ request }) => {
        methods.push(request.method);
        return HttpResponse.json({ token, issued_at: issuedAt });
      }),
      http.delete(url, ({ request }) => {
        methods.push(request.method);
        return HttpResponse.json({ status: "ok" });
      }),
    );
    await expect(fetchIntegrationToken(signal)).resolves.toEqual({ configured: true, issued_at: issuedAt });
    await expect(fetchIntegrationToken(signal)).resolves.toEqual({ configured: false, issued_at: null });
    await expect(issueIntegrationToken(signal)).resolves.toEqual({ token, issued_at: issuedAt });
    await expect(revokeIntegrationToken(signal)).resolves.toBeUndefined();
    expect(methods).toEqual(["GET", "POST", "DELETE"]);
  });

  it("отклоняет несогласованное состояние и неверный формат даты", async () => {
    server.use(
      http.get(url, () => HttpResponse.json({ configured: true, issued_at: null }), { once: true }),
      http.get(url, () => HttpResponse.json({ configured: false, issued_at: issuedAt }), { once: true }),
      http.get(url, () => HttpResponse.json({ configured: true, issued_at: "28.12.2026" })),
    );
    for (let index = 0; index < 3; index += 1) {
      await expect(fetchIntegrationToken(signal)).rejects.toThrow();
    }
  });

  it("не переносит содержимое неверного ответа выпуска в текст ошибки", async () => {
    const leaked = "tl_short-secret";
    server.use(
      http.post(url, () => HttpResponse.json({ token: leaked, issued_at: issuedAt }), { once: true }),
      http.post(url, () => HttpResponse.json({ token, issued_at: "вчера" })),
      http.delete(url, () => HttpResponse.json({ status: "failed" })),
    );
    const error = await issueIntegrationToken(signal).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).not.toContain(leaked);
    await expect(issueIntegrationToken(signal)).rejects.toThrow("Некорректный ответ на выпуск токена MCP");
    await expect(revokeIntegrationToken(signal)).rejects.toThrow();
  });
});
