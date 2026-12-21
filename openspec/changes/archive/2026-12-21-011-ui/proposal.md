# Proposal

## Why

Сейчас оболочка frontend показывает текстовый заголовок «TeachLoom», левое
сворачиваемое меню с единственным пунктом «Проекты» и стандартную заглушку
`favicon.ico`. Боковая панель занимает ширину рабочей зоны ради одной ссылки, а
фирменного логотипа и фавикона в приложении нет. Задача `011_ui` переводит
навигацию в верхнее меню с полным логотипом и добавляет краткий знак и фавикон.

## What Changes

- Добавляется краткая версия логотипа (только знак, без текста), полученная из
  `docs/branding/logo_full.svg` без изменения исходника: `docs/branding/logo_mark.svg`;
  во frontend полный логотип копируется в `services/frontend/public/brand/logo_full.svg`.
- Фавикон задаётся только средствами Next.js (файловая конвенция
  `src/app/icon.svg` на основе краткого знака); стандартная заглушка
  `src/app/favicon.ico` удаляется; nginx не меняется.
- **BREAKING (UI)**: левое сворачиваемое меню (`Sider`, кнопка
  «Свернуть/Развернуть меню») удаляется полностью.
- Верхняя шапка становится верхним меню: слева полный логотип (заголовок с
  доступным именем «TeachLoom», ссылка на `/`), сразу после него горизонтальное
  меню «Главное меню» с пунктом «Проекты» (выбран на `/`), справа в конце —
  существующая кнопка выхода «Выйти» (только при включённой защите и активной
  сессии).
- Логика выхода (`POST /auth/logout` → `/login`), страница `/login` без
  оболочки и поведение рабочей зоны (фиксированный верх, скролл только внутри
  таблицы) сохраняются.
- Обновляются Vitest-тесты оболочки, Playwright smoke, инструкции frontend,
  frontend skill (раздел Layout), README при необходимости и `docs/CHANGELOG.md`.

## Capabilities

### New Capabilities
- `frontend-branding`: фирменные ассеты интерфейса — полный логотип, краткий
  знак и фавикон, подключаемый средствами приложения.

### Modified Capabilities
- `frontend-navigation`: левое сворачиваемое меню заменяется верхним
  горизонтальным меню с логотипом, пунктом «Проекты» и слотом действий справа.
- `frontend-shell`: верхняя шапка показывает полный логотип вместо текстового
  заголовка и не содержит левого бокового меню.
- `teacher-auth-frontend`: кнопка выхода располагается в правом конце верхнего
  меню; страница `/login` описывается без верхнего меню (бокового меню больше нет).

## Impact

- Код: `services/frontend/src/app/MainScreenLayout.tsx`,
  `main-screen-layout.css`, `MainScreenLayout.test.tsx`, `src/app/icon.svg`
  (новый), удаление `src/app/favicon.ico`, `services/frontend/public/brand/logo_full.svg`
  (новый), `services/frontend/e2e/smoke.spec.ts`.
- Ассеты: новый `docs/branding/logo_mark.svg`; `docs/branding/logo_full.svg` не
  меняется.
- API backend, зависимости npm, Dockerfile, compose и nginx не меняются.
- Документация: `docs/instructions/frontend.md`, `.agents/skills/frontend/SKILL.md`
  (раздел «Layout главного экрана»), `README.md` (при необходимости),
  `docs/CHANGELOG.md` («Не выпущено»).
