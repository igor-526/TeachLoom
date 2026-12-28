import { z } from "zod";
import { apiFetch } from "@/api";
import { AuthActionSchema } from "@/features/auth/services/auth";
import type {
  IntegrationTokenIssueDto,
  IntegrationTokenStatusDto,
} from "@/types/api/integrationToken";

const path = "/auth/integration-token";
const issuedAt = z.iso.datetime({ offset: true });
const statusSchema = z.discriminatedUnion("configured", [
  z.object({ configured: z.literal(false), issued_at: z.null() }),
  z.object({ configured: z.literal(true), issued_at: issuedAt }),
]) satisfies z.ZodType<IntegrationTokenStatusDto>;
const issueSchema = z.object({
  token: z.string().regex(/^tl_[\w-]{43}$/),
  issued_at: issuedAt,
}) satisfies z.ZodType<IntegrationTokenIssueDto>;

export async function fetchIntegrationToken(signal: AbortSignal) {
  const response = await apiFetch(path, { signal, cache: "no-store", notify: false });
  return statusSchema.parse(response);
}

export async function issueIntegrationToken(signal: AbortSignal) {
  const response = await apiFetch(path, { method: "POST", signal, cache: "no-store", notify: false });
  // Не переносим содержимое ответа или ошибки в UI и телеметрию.
  const parsed = issueSchema.safeParse(response);
  if (!parsed.success) throw new Error("Некорректный ответ на выпуск токена MCP");
  return parsed.data;
}

export async function revokeIntegrationToken(signal: AbortSignal) {
  const response = await apiFetch(path, { method: "DELETE", signal, cache: "no-store", notify: false });
  AuthActionSchema.parse(response);
}
