import { afterEach, describe, expect, it } from "vitest";
import { getApiBaseUrl } from "./config";

describe("getApiBaseUrl", () => {
  const original = process.env.NEXT_PUBLIC_API_BASE_URL;

  afterEach(() => {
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

  it("бросает при пустом значении", () => {
    expect(() => getApiBaseUrl({ NEXT_PUBLIC_API_BASE_URL: "   " })).toThrow(
      /NEXT_PUBLIC_API_BASE_URL/,
    );
  });

  it("бросает если переменная отсутствует", () => {
    expect(() => getApiBaseUrl({})).toThrow(/NEXT_PUBLIC_API_BASE_URL/);
  });
});
