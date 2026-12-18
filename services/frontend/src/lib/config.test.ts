import { afterEach, describe, expect, it, vi } from "vitest";
import { getApiBaseUrl } from "./config";

describe("getApiBaseUrl", () => {
  const original = process.env.NEXT_PUBLIC_API_BASE_URL;

  afterEach(() => {
    vi.unstubAllGlobals();
    if (original === undefined) {
      delete process.env.NEXT_PUBLIC_API_BASE_URL;
    } else {
      process.env.NEXT_PUBLIC_API_BASE_URL = original;
    }
  });

  it("возвращает базу без завершающего слэша", () => {
    expect(
      getApiBaseUrl({ NEXT_PUBLIC_API_BASE_URL: "http://127.0.0.1:8400/" }),
    ).toBe("http://127.0.0.1:8400");
  });

  it("вычисляет поддомен api в режиме auto", () => {
    expect(
      getApiBaseUrl(
        { NEXT_PUBLIC_API_BASE_URL: "auto" },
        { protocol: "https:", hostname: "teachloom.devil-on-the-wheel.ru" },
      ),
    ).toBe("https://api.teachloom.devil-on-the-wheel.ru");
  });

  it("не дублирует префикс api в режиме auto", () => {
    expect(
      getApiBaseUrl(
        { NEXT_PUBLIC_API_BASE_URL: "AUTO" },
        { protocol: "https:", hostname: "api.teachloom.devil-on-the-wheel.ru" },
      ),
    ).toBe("https://api.teachloom.devil-on-the-wheel.ru");
  });

  it("бросает в режиме auto на localhost, IP-адресе и хосте без точки", () => {
    for (const hostname of [
      "localhost",
      "localhost.localdomain",
      "127.0.0.1",
      "::1",
      "[::1]",
      "intranet",
    ]) {
      expect(() =>
        getApiBaseUrl(
          { NEXT_PUBLIC_API_BASE_URL: "auto" },
          { protocol: "https:", hostname },
        ),
      ).toThrow(/auto/);
    }
  });

  it("бросает в режиме auto при неподдерживаемом протоколе", () => {
    expect(() =>
      getApiBaseUrl(
        { NEXT_PUBLIC_API_BASE_URL: "auto" },
        { protocol: "file:", hostname: "teachloom.example.com" },
      ),
    ).toThrow(/http:|https:/);
  });

  it("бросает в режиме auto вне браузера (SSR)", () => {
    vi.stubGlobal("window", undefined);
    expect(() => getApiBaseUrl({ NEXT_PUBLIC_API_BASE_URL: "auto" })).toThrow(
      /браузере/,
    );
  });

  it("бросает при пустом значении", () => {
    expect(() => getApiBaseUrl({ NEXT_PUBLIC_API_BASE_URL: "   " })).toThrow(
      /NEXT_PUBLIC_API_BASE_URL/,
    );
  });

  it("бросает если переменная отсутствует", () => {
    expect(() => getApiBaseUrl({})).toThrow(/NEXT_PUBLIC_API_BASE_URL/);
  });
});
