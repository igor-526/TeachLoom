/**
 * Маскирование секретов в тексте ошибок Playwright E2E.
 *
 * Call log APIRequestContext пишет все заголовки запроса и ответа (включая
 * cookie/set-cookie), а call log `locator.fill` — вводимое значение; при падении
 * этот текст попадает в вывод репортера и в `test-results/<тест>/error-context.md`.
 * Модуль не импортирует Playwright, чтобы его можно было проверять в Vitest.
 * Новые секретные cookie/заголовки добавляются сюда вместе с unit-тестом.
 */

export const REDACTED = "<redacted>";

const SECRET_HEADER_LINE =
  /^([ \t]*(?:-[ \t]*)?(?:cookie|set-cookie|authorization)[ \t]*:[ \t]*)(?!<redacted>[ \t]*$)\S.*$/gim;

const SECRET_COOKIE_PAIR =
  /\b(access_token|refresh_token|tl_teacher_session|tl_project_access|tl_session)=(?!<redacted>)[^;\s,&"']+/g;

const TOKEN_PARAM = /(?<![\w-])token=(?!<redacted>)[^&#;\s"']+/g;

type SecretList = readonly (string | null | undefined)[];

function exactSecretVariants(secrets: SecretList): string[] {
  const variants = new Set<string>();
  for (const secret of secrets) {
    if (!secret || !secret.trim()) continue;
    variants.add(secret);
    // В call log значение `fill(...)` выводится как JSON-строка с экранированием.
    variants.add(JSON.stringify(secret).slice(1, -1));
  }
  // Длинные варианты первыми, чтобы короткий не оставил хвост длинного.
  return [...variants].sort((a, b) => b.length - a.length);
}

export function redactSecrets(text: string, secrets: SecretList = []): string {
  let result = text;
  for (const secret of exactSecretVariants(secrets)) {
    result = result.split(secret).join(REDACTED);
  }
  return result
    .replace(SECRET_HEADER_LINE, `$1${REDACTED}`)
    .replace(SECRET_COOKIE_PAIR, `$1=${REDACTED}`)
    .replace(TOKEN_PARAM, `token=${REDACTED}`);
}

/**
 * Маскирует `message`/`stack` того же экземпляра: класс ошибки и кадры стека
 * нужны репортеру, чтобы указать строку теста. `cause` удаляется — его текст
 * не маскируется, а Playwright выводит его вместе с ошибкой.
 */
export function redactError(error: unknown, secrets: SecretList = []): Error {
  if (!(error instanceof Error)) {
    return new Error(redactSecrets(String(error), secrets));
  }
  error.message = redactSecrets(error.message, secrets);
  if (typeof error.stack === "string") {
    error.stack = redactSecrets(error.stack, secrets);
  }
  delete (error as { cause?: unknown }).cause;
  return error;
}

/** Структурная часть `TestInfoError` Playwright без импорта его типов. */
type TestInfoErrorLike = {
  message?: string;
  stack?: string;
  value?: string;
  errorContext?: string;
  cause?: TestInfoErrorLike;
};

const TEST_INFO_ERROR_TEXT_FIELDS = [
  "message",
  "stack",
  "value",
  "errorContext",
] as const;

/**
 * Маскирует ошибки `testInfo.errors` на месте: Playwright держит ссылки на эти
 * объекты и после teardown фикстур строит из них `error-context.md` (снимок
 * упавшего матчера в `errorContext`) и вывод репортера. Остальные поля
 * (`location` и т. п.) не меняются.
 */
export function redactTestInfoErrors<T extends TestInfoErrorLike>(
  errors: T[],
  secrets: SecretList = [],
): T[] {
  const redactInPlace = (error: TestInfoErrorLike): void => {
    for (const field of TEST_INFO_ERROR_TEXT_FIELDS) {
      const text = error[field];
      if (typeof text === "string") error[field] = redactSecrets(text, secrets);
    }
    if (error.cause) redactInPlace(error.cause);
  };
  errors.forEach(redactInPlace);
  return errors;
}
