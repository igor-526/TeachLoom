import { describe, expect, it } from "vitest";
import {
  REDACTED,
  redactError,
  redactSecrets,
  redactTestInfoErrors,
} from "./redaction";

// Только фиктивные значения: реальные секреты в тестах и их выводе запрещены.
const FAKE_PASSWORD = "TL-FAKE-password";

// Формат call log APIRequestContext в @playwright/test 1.66 (`fetchLog`).
const CALL_LOG = [
  "apiRequestContext.get: Request context disposed.",
  "Call log:",
  "  - → GET http://127.0.0.1:8400/projects/demo/accesses",
  "  -   user-agent: Playwright/1.66.0",
  "  -   Cookie: access_token=TL-FAKE-access; refresh_token=TL-FAKE-refresh",
  "  -   AUTHORIZATION: Bearer TL-FAKE-bearer",
  "  - ← 200 OK",
  "  -   set-cookie: tl_teacher_session=TL-FAKE-teacher-session; Path=/; HttpOnly",
  "  -   content-type: application/json",
].join("\n");

describe("redactSecrets", () => {
  it("маскирует заголовки cookie/set-cookie/authorization в любом регистре", () => {
    const result = redactSecrets(CALL_LOG);

    expect(result).not.toContain("TL-FAKE-");
    expect(result).toContain(`  -   Cookie: ${REDACTED}`);
    expect(result).toContain(`  -   AUTHORIZATION: ${REDACTED}`);
    expect(result).toContain(`  -   set-cookie: ${REDACTED}`);
  });

  it("сохраняет метод, URL, статус и посторонние строки", () => {
    const result = redactSecrets(CALL_LOG);

    expect(result).toContain("apiRequestContext.get: Request context disposed.");
    expect(result).toContain("  - → GET http://127.0.0.1:8400/projects/demo/accesses");
    expect(result).toContain("  - ← 200 OK");
    expect(result).toContain("  -   user-agent: Playwright/1.66.0");
    expect(result).toContain("  -   content-type: application/json");
  });

  it("маскирует пары cookie авторизации и ссылок доступа вне заголовков", () => {
    const text = [
      "access_token=TL-FAKE-access",
      "refresh_token=TL-FAKE-refresh;",
      "tl_teacher_session=TL-FAKE-teacher-session",
      "tl_project_access=TL-FAKE-project-access",
      "tl_session=TL-FAKE-session",
    ].join(" ");

    expect(redactSecrets(text)).toBe(
      [
        `access_token=${REDACTED}`,
        `refresh_token=${REDACTED};`,
        `tl_teacher_session=${REDACTED}`,
        `tl_project_access=${REDACTED}`,
        `tl_session=${REDACTED}`,
      ].join(" "),
    );
  });

  it("маскирует параметр token= в URL", () => {
    const result = redactSecrets(
      "→ GET http://127.0.0.1:8480/demo/?token=TL-FAKE-link-token&lang=ru",
    );

    expect(result).toBe(
      `→ GET http://127.0.0.1:8480/demo/?token=${REDACTED}&lang=ru`,
    );
  });

  it("маскирует точные секреты, в том числе пароль в call log fill", () => {
    const text = [
      "locator.fill: Timeout 5000ms exceeded.",
      "Call log:",
      `  - fill("${FAKE_PASSWORD}")`,
      "  - waiting for getByLabel('Пароль')",
    ].join("\n");

    const result = redactSecrets(text, [FAKE_PASSWORD]);

    expect(result).not.toContain("TL-FAKE-");
    expect(result).toContain(`  - fill("${REDACTED}")`);
    expect(result).toContain("  - waiting for getByLabel('Пароль')");
  });

  it("не меняет текст для пустого и пробельного секрета", () => {
    const text = "обычный текст без секретов";

    expect(redactSecrets(text, ["", "   ", undefined])).toBe(text);
  });

  it("повторное маскирование не меняет результат", () => {
    const once = redactSecrets(CALL_LOG, [FAKE_PASSWORD]);

    expect(redactSecrets(once, [FAKE_PASSWORD])).toBe(once);
  });
});

describe("redactError", () => {
  it("маскирует message и stack того же экземпляра и убирает cause", () => {
    const error = new TypeError(CALL_LOG, {
      cause: new Error("access_token=TL-FAKE-access"),
    });
    error.stack = `TypeError: ${CALL_LOG}\n    at smoke.spec.ts:63:5`;

    const result = redactError(error, [FAKE_PASSWORD]);

    expect(result).toBe(error);
    expect(result).toBeInstanceOf(TypeError);
    expect(result.message).not.toContain("TL-FAKE-");
    expect(result.stack).not.toContain("TL-FAKE-");
    expect(result.message).toContain(REDACTED);
    expect(result.stack).toContain("at smoke.spec.ts:63:5");
    expect("cause" in result).toBe(false);
  });

  it("превращает не-Error в Error с замаскированным текстом", () => {
    const result = redactError(`fill("${FAKE_PASSWORD}")`, [FAKE_PASSWORD]);

    expect(result).toBeInstanceOf(Error);
    expect(result.message).toBe(`fill("${REDACTED}")`);
  });
});

// Снимок упавшего матчера (`TestInfoError.errorContext`) в формате ARIA YAML.
const MATCHER_SNAPSHOT = [
  "- main:",
  '  - heading "Вход" [level=1]',
  `  - textbox "Пароль": ${FAKE_PASSWORD}`,
  '  - button "Войти"',
].join("\n");

describe("redactTestInfoErrors", () => {
  it("маскирует пароль в снимке матчера на месте, сохраняя массив и объекты", () => {
    const location = { file: "smoke.spec.ts", line: 63, column: 5 };
    const error = {
      message: `Error: expect(page).toHaveURL(expected) failed\n  - fill("${FAKE_PASSWORD}")`,
      stack: `Error: fill("${FAKE_PASSWORD}")\n    at smoke.spec.ts:63:5`,
      value: "access_token=TL-FAKE-access",
      errorContext: MATCHER_SNAPSHOT,
      location,
    };
    const errors = [error];

    const result = redactTestInfoErrors(errors, [FAKE_PASSWORD]);

    expect(result).toBe(errors);
    expect(result[0]).toBe(error);
    expect(error.location).toBe(location);
    expect(location).toEqual({ file: "smoke.spec.ts", line: 63, column: 5 });
    expect(JSON.stringify(errors)).not.toContain("TL-FAKE-");
    expect(error.errorContext).toBe(
      [
        "- main:",
        '  - heading "Вход" [level=1]',
        `  - textbox "Пароль": ${REDACTED}`,
        '  - button "Войти"',
      ].join("\n"),
    );
    expect(error.message).toContain("expect(page).toHaveURL(expected) failed");
    expect(error.message).toContain(`fill("${REDACTED}")`);
    expect(error.stack).toContain("at smoke.spec.ts:63:5");
    expect(error.value).toBe(`access_token=${REDACTED}`);
  });

  it("маскирует пароль с кавычкой и обратной косой чертой в экранированном виде", () => {
    const secret = 'TL-FAKE-pa"ss\\word';
    const error = {
      errorContext: `- textbox "Пароль": ${JSON.stringify(secret)}`,
    };

    redactTestInfoErrors([error], [secret]);

    expect(error.errorContext).toBe(`- textbox "Пароль": "${REDACTED}"`);
  });

  it("рекурсивно маскирует вложенный cause на месте", () => {
    const inner = { message: `fill("${FAKE_PASSWORD}")` };
    const middle = { stack: "refresh_token=TL-FAKE-refresh", cause: inner };
    const error = { message: "outer", cause: middle };

    redactTestInfoErrors([error], [FAKE_PASSWORD]);

    expect(error.cause).toBe(middle);
    expect(middle.cause).toBe(inner);
    expect(middle.stack).toBe(`refresh_token=${REDACTED}`);
    expect(inner.message).toBe(`fill("${REDACTED}")`);
  });

  it("без секретов не меняет снимок без шаблонных секретов", () => {
    const error = { errorContext: MATCHER_SNAPSHOT };

    redactTestInfoErrors([error]);

    expect(error.errorContext).toBe(MATCHER_SNAPSHOT);
  });
});
