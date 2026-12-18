import type { ApiFetchOptions } from "@/types/api/http";
import { getApiBaseUrl } from "@/lib/config";
import { parseErrorDetail } from "./errors";
import { notifyApiError } from "@/lib/notifications";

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

export async function apiFetch<T = unknown>(
  path: string,
  options: ApiFetchOptions = {},
): Promise<T> {
  const { baseUrl, notify = true, headers, ...init } = options;
  const root = baseUrl ?? getApiBaseUrl();
  const url = joinUrl(root, path);

  const response = await fetch(url, {
    ...init,
    headers: {
      Accept: "application/json",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
  });

  if (!response.ok) {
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
