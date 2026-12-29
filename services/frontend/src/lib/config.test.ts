import { afterEach, describe, expect, it, vi } from "vitest";
import { getApiBaseUrl, getMcpBaseUrl } from "./config";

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

describe("getMcpBaseUrl", () => {
  const auto = { NEXT_PUBLIC_MCP_BASE_URL: "auto" };
  const domain = "teachloom.devil-on-the-wheel.ru";

  afterEach(() => vi.unstubAllGlobals());

  it("вычисляет поддомен MCP независимо от адреса API", () => {
    expect(
      getMcpBaseUrl(
        { ...auto, NEXT_PUBLIC_API_BASE_URL: "http://127.0.0.1:8400" },
        new URL(`https://${domain}`),
      ),
    ).toBe(`https://mcp.${domain}`);
  });

  it("распознаёт AUTO с пробелами и сохраняет префикс без порта и пути", () => {
    expect(
      getMcpBaseUrl(
        { NEXT_PUBLIC_MCP_BASE_URL: " AUTO " },
        new URL(`http://MCP.${domain}:3400/settings`),
      ),
    ).toBe(`http://mcp.${domain}`);
  });

  it("бросает в режиме auto вне браузера", () => {
    vi.stubGlobal("window", undefined);
    expect(() => getMcpBaseUrl(auto)).toThrow(/NEXT_PUBLIC_MCP_BASE_URL=auto.*браузере/);
  });

  it.each(["file:", "ftp:"])("отклоняет протокол %s", (protocol) => {
    expect(() => getMcpBaseUrl(auto, { protocol, hostname: domain })).toThrow(
      /NEXT_PUBLIC_MCP_BASE_URL=auto.*http:.*https:/,
    );
  });

  it.each(["", "localhost", "localhost.localdomain", "127.0.0.1", "::1", "[::1]", "intranet"])(
    "отклоняет хост %j",
    (hostname) => {
      expect(() => getMcpBaseUrl(auto, { protocol: "https:", hostname })).toThrow(
        /NEXT_PUBLIC_MCP_BASE_URL=auto.*домен/,
      );
    },
  );

  it("нормализует явный адрес без обращения к API и адресу браузера", () => {
    expect(
      getMcpBaseUrl({
        NEXT_PUBLIC_API_BASE_URL: "auto",
        NEXT_PUBLIC_MCP_BASE_URL: " https://mcp.stand.example.com/// ",
      }, new URL("http://localhost:3400")),
    ).toBe("https://mcp.stand.example.com");
  });

  it.each([undefined, "", "   "])("выбирает origin API при значении %j", (configured) => {
    expect(getMcpBaseUrl({
      NEXT_PUBLIC_MCP_BASE_URL: configured,
      NEXT_PUBLIC_API_BASE_URL: "https://api.example.com:8443/v1/",
    })).toBe("https://api.example.com:8443");
  });

  it("использует origin вычисленного адреса API при пустой переменной MCP", () => {
    expect(
      getMcpBaseUrl({ NEXT_PUBLIC_API_BASE_URL: "auto" }, new URL(`https://${domain}`)),
    ).toBe(`https://api.${domain}`);
  });

  it.each(["localhost", "localhost.localdomain", "127.0.0.1", "[::1]"])(
    "для локального API на %s выбирает порт MCP на loopback",
    (hostname) => {
      expect(getMcpBaseUrl({ NEXT_PUBLIC_API_BASE_URL: `http://${hostname}:8400` })).toBe(
        "http://127.0.0.1:8411",
      );
    },
  );
});
