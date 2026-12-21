import {
  test as base,
  expect,
  type APIRequestContext,
  type Locator,
} from "@playwright/test";
import { redactError, redactTestInfoErrors } from "./redaction";

/**
 * Фикстуры E2E с маскированием секретов при падении. Спеки импортируют
 * `test`/`expect` только отсюда, а реальный пароль вводят через `fillSecret`.
 * Второй параметр фикстур назван `provide`: вызов `use(...)` правило
 * `react-hooks/rules-of-hooks` из `eslint-config-next` считает хуком React.
 */

function teacherPassword(): string | undefined {
  return process.env.PLAYWRIGHT_TEACHER_PASSWORD;
}

/** Значения, введённые через `fillSecret` в этом worker. */
const filledSecrets = new Set<string>();

/**
 * Call log ошибки запроса содержит заголовки `cookie`/`set-cookie` с токенами
 * входа. Отказ ожидающего запроса при закрытии контекста (тайм-аут теста)
 * проходит через тот же промис и тоже маскируется.
 */
function redactingRequest(request: APIRequestContext): APIRequestContext {
  return new Proxy(request, {
    get(target, property) {
      const value: unknown = Reflect.get(target, property, target);
      if (typeof value !== "function") return value;
      const methods = target as unknown as Record<
        PropertyKey,
        (...args: unknown[]) => unknown
      >;
      return (...args: unknown[]) => {
        try {
          // Вызов через свойство: Playwright берёт имя операции из стека
          // (`apiRequestContext.get`), а не `apply`.
          const result = methods[property](...args);
          if (result instanceof Promise) {
            return result.catch((error: unknown) => {
              throw redactError(error, [teacherPassword()]);
            });
          }
          return result;
        } catch (error) {
          throw redactError(error, [teacherPassword()]);
        }
      };
    },
  });
}

export const test = base.extend({
  request: async ({ request }, provide) => {
    await provide(redactingRequest(request));
  },
  page: async ({ page }, provide, testInfo) => {
    await provide(page);
    // Снимок упавшего матчера (`errorContext`) и текст ошибки содержат значения
    // полей ввода; error-context.md пишется из `testInfo.errors` уже после
    // teardown фикстур, поэтому маскировать нужно здесь, на месте.
    if (testInfo.errors.length > 0) {
      redactTestInfoErrors(testInfo.errors, [
        teacherPassword(),
        ...filledSecrets,
      ]);
    }
    // Снимок страницы для error-context.md снимается при закрытии контекста,
    // уже после teardown этой фикстуры, и включает значения полей ввода.
    if (testInfo.status !== testInfo.expectedStatus) {
      await page
        .evaluate(() => {
          document
            .querySelectorAll<HTMLInputElement>('input[type="password"]')
            .forEach((input) => {
              input.value = "";
            });
        })
        .catch(() => undefined);
    }
  },
});

export { expect };

/** Call log `locator.fill` содержит вводимое значение. */
export async function fillSecret(locator: Locator, value: string): Promise<void> {
  if (value.trim()) filledSecrets.add(value);
  try {
    await locator.fill(value);
  } catch (error) {
    throw redactError(error, [value]);
  }
}
