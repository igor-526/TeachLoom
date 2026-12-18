import { z } from "zod";
import type { ApiDetail } from "@/types/api/http";

const ApiDetailSchema = z.object({ detail: z.string() }) satisfies z.ZodType<ApiDetail>;

const UNSAFE_DETAIL = /<\s*html|<\s*body|traceback|stack\s*trace/i;

export async function parseErrorDetail(response: Response): Promise<string> {
  const fallback = `Запрос завершился ошибкой (${response.status})`;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return fallback;
  }

  try {
    const body: unknown = await response.json();
    const parsed = ApiDetailSchema.safeParse(body);
    if (!parsed.success) {
      return fallback;
    }
    const detail = parsed.data.detail.trim();
    if (!detail || UNSAFE_DETAIL.test(detail)) {
      return fallback;
    }
    return detail;
  } catch {
    return fallback;
  }
}
