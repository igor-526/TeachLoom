const AUTO_MODE = "auto";
const IPV4_PATTERN = /^\d{1,3}(?:\.\d{1,3}){3}$/;

export interface BrowserLocationLike {
  protocol: string;
  hostname: string;
}

function resolveAutoBaseUrl(
  service: "api" | "mcp",
  location?: BrowserLocationLike,
): string {
  const setting = `NEXT_PUBLIC_${service.toUpperCase()}_BASE_URL=auto`;
  const current =
    location ?? (typeof window !== "undefined" ? window.location : undefined);
  if (!current?.protocol || !current.hostname) {
    throw new Error(
      `${setting} доступен только в браузере с доменным именем.`,
    );
  }

  const protocol = current.protocol.toLowerCase();
  if (protocol !== "http:" && protocol !== "https:") {
    throw new Error(
      `${setting} поддерживает только протоколы http: и https: (получено ${current.protocol}).`,
    );
  }

  const hostname = current.hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  const isUnsupportedHost =
    !hostname ||
    hostname === "localhost" ||
    hostname === "localhost.localdomain" ||
    !hostname.includes(".") ||
    IPV4_PATTERN.test(hostname) ||
    hostname.includes(":");

  if (isUnsupportedHost) {
    throw new Error(
      `${setting} требует доменного имени в браузере (получен хост ${current.hostname}).`,
    );
  }

  const prefix = `${service}.`;
  const host = hostname.startsWith(prefix) ? hostname : prefix + hostname;
  return `${protocol}//${host}`;
}

// Статическое обращение нужно Next для подстановки значения в клиентский бандл.
export function getApiBaseUrl(
  env?: Record<string, string | undefined>,
  location?: BrowserLocationLike,
): string {
  const raw = (
    env ?? {
      NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL,
    }
  ).NEXT_PUBLIC_API_BASE_URL?.trim();
  if (!raw) {
    throw new Error(
      "NEXT_PUBLIC_API_BASE_URL не задан: укажите базу API (например http://127.0.0.1:8400 из compose port) или auto.",
    );
  }
  if (raw.toLowerCase() === AUTO_MODE) {
    return resolveAutoBaseUrl("api", location);
  }
  return raw.replace(/\/+$/, "");
}

export function getMcpBaseUrl(
  env?: Record<string, string | undefined>,
  location?: BrowserLocationLike,
): string {
  const configured = (env ?? {
    NEXT_PUBLIC_MCP_BASE_URL: process.env.NEXT_PUBLIC_MCP_BASE_URL,
  }).NEXT_PUBLIC_MCP_BASE_URL?.trim();
  if (configured?.toLowerCase() === AUTO_MODE) {
    return resolveAutoBaseUrl("mcp", location);
  }
  if (configured) return configured.replace(/\/+$/, "");

  const api = new URL(getApiBaseUrl(env, location));
  if (["localhost", "localhost.localdomain", "127.0.0.1", "[::1]"].includes(api.hostname)) {
    return "http://127.0.0.1:8411";
  }
  return api.origin;
}
