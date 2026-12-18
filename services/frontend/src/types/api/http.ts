export type ApiDetail = { detail: string };

export type ApiErrorPayload = {
  status: number;
  detail: string;
};

export type ApiFetchOptions = RequestInit & {
  baseUrl?: string;
  notify?: boolean;
  skipAuthRefresh?: boolean;
};
