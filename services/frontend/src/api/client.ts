import type { ApiFetchOptions } from "@/types/api/http";
import { notifyUnauthorized } from "@/lib/authEvents";
import { getApiBaseUrl } from "@/lib/config";
import { notifyApiError } from "@/lib/notifications";
import { parseErrorDetail } from "./errors";

const NO_REFRESH_PATHS = new Set([
  "/auth/login",
  "/auth/refresh",
  "/auth/logout",
  "/auth/status",
]);

let refreshPromise: Promise<boolean> | null = null;

export class ApiClientError extends Error {
  readonly status: number;
  readonly detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.name = "ApiClientError";
    this.status = status;
    this.detail = detail;
  }
}

function joinUrl(baseUrl: string, path: string): string {
  const base = baseUrl.replace(/\/+$/, "");
  const suffix = path.startsWith("/") ? path : `/${path}`;
  return `${base}${suffix}`;
}

function normalizePath(path: string): string {
  const withoutQuery = path.split(/[?#]/, 1)[0] ?? "";
  const withLeadingSlash = withoutQuery.startsWith("/")
    ? withoutQuery
    : `/${withoutQuery}`;
  return withLeadingSlash.length > 1
    ? withLeadingSlash.replace(/\/+$/, "")
    : withLeadingSlash;
}

export function attemptAuthRefresh(baseUrl?: string): Promise<boolean> {
  if (refreshPromise) {
    return refreshPromise;
  }

  const root = baseUrl ?? getApiBaseUrl();
  const url = joinUrl(root, "/auth/refresh");
  const current = fetch(url, {
    method: "POST",
    credentials: "include",
    headers: { Accept: "application/json" },
  })
    .then((response) => response.ok)
    .catch(() => false)
    .finally(() => {
      if (refreshPromise === current) {
        refreshPromise = null;
      }
    });

  refreshPromise = current;
  return current;
}

export async function apiFetch<T = unknown>(
  path: string,
  options: ApiFetchOptions = {},
): Promise<T> {
  const {
    baseUrl,
    notify = true,
    skipAuthRefresh = false,
    headers,
    ...init
  } = options;
  const root = baseUrl ?? getApiBaseUrl();
  const url = joinUrl(root, path);

  const response = await fetch(url, {
    ...init,
    credentials: init.credentials ?? "include",
    headers: {
      Accept: "application/json",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
  });

  if (!response.ok) {
    const canRefresh =
      response.status === 401 &&
      !skipAuthRefresh &&
      !NO_REFRESH_PATHS.has(normalizePath(path));

    if (canRefresh) {
      const refreshed = await attemptAuthRefresh(root);
      if (refreshed) {
        return apiFetch<T>(path, { ...options, skipAuthRefresh: true });
      }
      notifyUnauthorized();
      const detail = await parseErrorDetail(response);
      throw new ApiClientError(401, detail);
    }

    const detail = await parseErrorDetail(response);
    if (notify) {
      notifyApiError(response.status, detail);
    }
    throw new ApiClientError(response.status, detail);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
