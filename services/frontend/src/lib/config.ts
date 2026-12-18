// Статическое обращение нужно Next для подстановки значения в клиентский бандл.
export function getApiBaseUrl(env?: Record<string, string | undefined>): string {
  const raw = (
    env ?? {
      NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL,
    }
  ).NEXT_PUBLIC_API_BASE_URL?.trim();
  if (!raw) {
    throw new Error(
      "NEXT_PUBLIC_API_BASE_URL не задан: укажите базу API (например http://127.0.0.1:8400 из compose port).",
    );
  }
  return raw.replace(/\/+$/, "");
}
