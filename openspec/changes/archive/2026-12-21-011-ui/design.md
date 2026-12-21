# Design

## Context

Мотивация — в `proposal.md`, требования — в `specs/`. Фактический baseline
(HEAD `65452d0`):

- `src/app/layout.tsx`: `metadata = { title: "TeachLoom", description }`, без
  `icons`; оболочка монтируется через `AuthGate Layout={MainScreenLayout}`.
- `src/app/MainScreenLayout.tsx`: `<div.main-screen>` → `<header.main-screen__top>`
  с `Typography.Title level={2}` «TeachLoom» и слотом `.main-screen__actions-slot`
  (`aria-hidden` без действий) → `Layout` с `Sider` (220/64 px, состояние
  `collapsed`, кнопка `main-screen-sider-toggle` «Свернуть/Развернуть меню») и
  `Content.main-screen__table-zone`. В `Menu mode="inline"` один пункт
  «Проекты» (`ProjectOutlined`, `Link href="/"`), `resolveSelectedKeys` всегда
  возвращает `["projects"]`.
- Выход: `AuthGate` передаёт `actions={enabled ? <LogoutButton /> : undefined}`;
  `LogoutButton` — `IconButton` с `LogoutOutlined`, tooltip «Выйти»,
  `data-testid="auth-logout-button"`, вызывает `useAuth().logout()`
  (`POST /auth/logout` → `/login`). `/login` рендерится без `Layout`.
- Фавикон: `src/app/favicon.ico` (15086 байт, заглушка шаблона Next.js);
  `services/frontend/public/` содержит только `.gitkeep`; `next.config.ts` —
  только `output: "standalone"`; middleware/proxy нет, поэтому статические
  маршруты (`/icon.svg`, `/brand/*`) не проходят через авторизацию.
- Тесты, завязанные на боковое меню: `src/app/MainScreenLayout.test.tsx`
  (сценарии sider/toggle), `e2e/smoke.spec.ts` (строки ~110–131: sider, toggle,
  `ant-layout-sider-collapsed`). Проверки заголовка «TeachLoom» по роли heading
  есть в `MainScreenLayout.test.tsx`, `page.test.tsx` и `e2e/smoke.spec.ts`.
- Логотип `docs/branding/logo_full.svg` (sha256 `959b6d1f…92ef1b`, untracked):
  `viewBox="80 130 1990 460"`, 5 градиентов в `<defs>`, знак — 5 путей
  в `<g transform="scale(1.028409)">` (габариты после масштаба ≈ x 121…627,
  y 171…565), надпись — 2 пути вне группы (`fill="#191746"` «Teach» и
  `fill="#592bb5"` «Loom»).
- Docker build context frontend — `services/frontend`, поэтому файлы из `docs/`
  в образ не попадают; `Dockerfile` копирует `public/` в runner.

## Goals / Non-Goals

**Goals:**
- Краткий знак как отдельный файл брендинга и фавикон из него только через
  файловую конвенцию Next.js.
- Одна горизонтальная полоса верхнего меню вместо шапки + `Sider` без потери
  навигации и выхода.
- Сохранение существующих `data-testid` оболочки, доступного имени «TeachLoom»
  и логики авторизации.

**Non-Goals:**
- PNG/ICO-варианты, `apple-icon`, web manifest, тёмная тема логотипа.
- Адаптивное «бургер»-меню и краткий знак в шапке на узких экранах (пункт меню
  один, переполнения нет).
- Изменения nginx, Dockerfile, compose, backend и npm-зависимостей.
- Новые пункты меню или разделы.

## Decisions

### D1. Размещение ассетов

| Файл | Содержимое | Назначение |
|---|---|---|
| `docs/branding/logo_full.svg` | без изменений | исходник (read-only) |
| `docs/branding/logo_mark.svg` | новый: краткий знак | эталон краткого знака |
| `services/frontend/public/brand/logo_full.svg` | побайтная копия `docs/branding/logo_full.svg` | полный логотип в верхнем меню, URL `/brand/logo_full.svg` |
| `services/frontend/src/app/icon.svg` | побайтная копия `docs/branding/logo_mark.svg` | фавикон (файловая конвенция Next.js) |

- `logo_mark.svg` строится из `logo_full.svg`: тот же корневой `<svg
  xmlns=… role="img" aria-label="TeachLoom">`, все 5 `<linearGradient>` из
  `<defs>` и группа `<g transform="scale(1.028409)">` с 5 путями знака без
  изменений координат; 2 пути надписи (`#191746`, `#592bb5`) удаляются.
  `viewBox` — **квадратный**, центрированный по знаку с полем ≈2–3 %:
  ориентир `viewBox="109 103 531 531"` (центр ≈ (374, 368), сторона ≥ 506 +
  поля). Исполнитель проверяет визуально (растеризация, например
  `rsvg-convert`/браузер), что знак не обрезан, и при необходимости уточняет
  числа, сохраняя квадрат. Атрибуты `width`/`height` не задаются.
- Почему квадратный эталон, а не плотный прямоугольник: фавикон обязан быть
  квадратным, а один файл позволяет держать `icon.svg` побайтной копией
  эталона и проверять совпадение по sha256. Альтернатива (два варианта знака) —
  лишний артефакт без потребителя.
- Почему копия в `public/`, а не ссылка на `docs/`: build context образа —
  `services/frontend`. Почему `public/brand/`, а не статический `import` SVG:
  стабильный URL для e2e-проверки загрузки и без зависимости от загрузчиков
  bundler. Краткий знак в `public/` не копируется — у него нет потребителя
  кроме фавикона (YAGNI).

### D2. Фавикон только средствами Next.js

- Добавляется `src/app/icon.svg`; Next.js App Router сам генерирует
  `<link rel="icon" href="/icon.svg?<hash>" type="image/svg+xml" sizes="any">`
  для всех маршрутов, включая `/login`, и отдаёт файл как статический маршрут.
- `src/app/favicon.ico` удаляется: иначе Next.js добавит вторую ссылку на
  заглушку, и браузер может выбрать её.
- `metadata.icons` в `layout.tsx` **не** задаётся (файловая конвенция уже
  формирует ссылку; двойное объявление дублирует `<link>`).
- nginx/compose не меняются (требование задачи). Альтернатива
  `public/favicon.ico` отклонена: требует растрового ICO и не нужна при SVG.

### D3. Верхнее меню (Ant Design `Layout.Header` + `Menu`)

Структура `MainScreenLayout` (клиентский компонент, API `{ children, actions }`
не меняется):

```
<Layout className="main-screen" data-testid="main-screen">
  <Layout.Header className="main-screen__top" data-testid="main-screen-top">
    <h1 className="main-screen__brand">
      <Link href="/">                      // логотип ведёт на «/»
        <Image src="/brand/logo_full.svg" alt="TeachLoom" … />
      </Link>
    </h1>
    <nav className="main-screen__nav" aria-label="Главное меню">
      <Menu mode="horizontal" selectedKeys={…} items={NAV_ITEMS} disabledOverflow />
    </nav>
    <div className="main-screen__actions-slot" data-testid="main-screen-actions-slot"
         aria-hidden={actions ? undefined : "true"}>{actions}</div>
  </Layout.Header>
  <Layout.Content className="main-screen__table-zone"
                  data-testid="main-screen-table-zone" aria-label="Рабочая область">
    {children}
  </Layout.Content>
</Layout>
```

- Логотип: `next/image` (правило `@next/next/no-img-element` запрещает `<img>`),
  `alt="TeachLoom"`, высота 32 px, ширина по пропорции `viewBox` 1990:460
  (≈ 138 px), `unoptimized` (SVG не оптимизируется), предзагрузка как LCP-
  элемента без предупреждений `next build`. Обёртка `<h1>` сохраняет роль
  heading с доступным именем «TeachLoom» (имя вычисляется из `alt`), поэтому
  существующие проверки `getByRole("heading", { name: "TeachLoom" })` в
  `page.test.tsx` и e2e остаются валидными. `Typography.Title` удаляется.
- `Menu`: `mode="horizontal"`, светлая тема, `disabledOverflow` (без «…»
  при узкой ширине и в jsdom), пункт `projects` с `ProjectOutlined` и
  `<Link href="/">Проекты</Link>` переносится из `Sider` без изменений;
  `resolveSelectedKeys` остаётся (единственный раздел, всегда `["projects"]`).
- Раскладка CSS (`main-screen-layout.css`): `.main-screen` — `100vh`/`100dvh`,
  `overflow: hidden`, колонка; `.main-screen__top` — `display: flex`,
  `align-items: center`, `gap: 24px`, `padding: 0 24px`, высота 56 px,
  `flex-shrink: 0`, `background: #ffffff` (переопределяет тёмный фон
  `Layout.Header` по умолчанию), нижняя граница `#f0f0f0`, `line-height`
  без наследования 64 px; `.main-screen__brand` — `margin: 0`, `display: flex`,
  `flex-shrink: 0`; `.main-screen__nav` — `flex: 1; min-width: 0`, у меню
  убраны нижняя граница и фон; `.main-screen__actions-slot` — `margin-left:
  auto`, `flex-shrink: 0`, прежние `min-width: 48px; min-height: 32px`;
  `.main-screen__table-zone` — `flex: 1; min-height: 0; min-width: 0;
  overflow: hidden`, колонка, прежние отступы `16px 24px 24px`.
- Удаляются: `Sider`, `useState`/`collapsed`, `MenuFoldOutlined`/
  `MenuUnfoldOutlined`, `Button`, классы `.main-screen__body`,
  `.main-screen__sider*`, `.main-screen__menu`, `.main-screen__title`,
  `data-testid` `main-screen-sider` и `main-screen-sider-toggle`. Сохраняются
  `main-screen`, `main-screen-top`, `main-screen-actions-slot`,
  `main-screen-table-zone`.
- Альтернатива — оставить `<header>` и вручную стилизовать: отклонена в пользу
  `Layout.Header`/`Layout.Content` (канон Ant Design в skill, единый `Layout`).

### D4. Судьба пунктов бокового меню

- «Проекты» — перенесён в верхнее «Главное меню» (единственный пункт baseline).
- Кнопка «Свернуть/Развернуть меню» — удалена без замены: горизонтальное меню
  не занимает ширину рабочей зоны, сворачивать нечего.
- Функциональность не теряется: навигация на `/` доступна через пункт
  «Проекты» и логотип.

### D5. Кнопка выхода

- `AuthGate`, `LogoutButton`, `useAuth`, `auth.ts` не меняются: та же иконка
  `LogoutOutlined`, tooltip «Выйти», `loading` на время запроса,
  `POST /auth/logout` → переход на `/login`. Меняется только положение слота
  — правый конец верхнего меню.
- При `enabled: false` кнопки нет, слот пустой с `aria-hidden="true"`.

### D6. Тесты

- `src/app/MainScreenLayout.test.tsx` переписывается под верхнее меню:
  heading «TeachLoom» содержит `img` с `alt="TeachLoom"` и `src`, указывающим
  на `/brand/logo_full.svg`; ссылка логотипа ведёт на `/`; навигация «Главное
  меню» — горизонтальное меню (`ant-menu-horizontal`) с выбранным пунктом
  «Проекты» (`href="/"`); порядок в шапке «логотип → навигация → слот
  действий» (слот — последний дочерний элемент `main-screen-top`);
  отсутствие `main-screen-sider`, `main-screen-sider-toggle` и кнопок
  «Свернуть/Развернуть меню»; сохранение узла heading при `rerender`;
  `overflow: hidden` у корня и рабочей зоны; `actions` и `aria-hidden` слота.
- Новый `src/app/brandAssets.test.ts` (Node `fs`, без сети): `src/app/icon.svg`
  и `public/brand/logo_full.svg` существуют и являются SVG; у `icon.svg`
  квадратный `viewBox`, нет путей надписи (`#191746`, `#592bb5`), есть 5
  градиентов знака; `src/app/favicon.ico` отсутствует. Сравнение с `docs/`
  делается командой sha256 (тест не выходит за пределы пакета).
- `page.test.tsx`, тесты `AuthGate`/`LoginScreen` не должны требовать правок;
  если правка понадобится — только под новое DOM без изменения поведения.
- `e2e/smoke.spec.ts`: блок «Левое сворачиваемое меню» заменяется проверками
  верхнего меню: видимый логотип (`img` «TeachLoom», `naturalWidth > 0`),
  навигация «Главное меню» с выбранным «Проекты», `main-screen-sider` —
  0 элементов; при включённой защите кнопка «Выйти» правее навигации и у
  правого края шапки (по `boundingBox`); `link[rel="icon"]` указывает на
  `/icon.svg`, ответ `200` и `image/svg+xml`. Остальные сценарии не меняются.

### D7. Документация

- `docs/instructions/frontend.md`: строка про кнопку выхода «в шапке» →
  «в правом конце верхнего меню»; новый раздел «Верхнее меню и брендинг
  (`011_ui`)» (состав меню, ассеты, фавикон только `src/app/icon.svg`, правило
  синхронизации копий с `docs/branding/`).
- `.agents/skills/frontend/SKILL.md`, раздел «Layout главного экрана»: верхнее
  меню (`Layout.Header`: логотип → «Главное меню» → слот действий справа), без
  бокового меню; фавикон — только файловая конвенция Next.js, не nginx.
- `README.md` — только если в нём появится/нужна ссылка на брендинг (сейчас
  меню не упоминается; правка необязательна).
- `docs/CHANGELOG.md` — пункт под «Не выпущено».

## Risks / Trade-offs

- [Старые браузеры без SVG-фавиконов] → Принято: целевые браузеры поддерживают
  `image/svg+xml`; ICO/PNG — Non-Goal.
- [Кэш фавикона в браузере показывает старую иконку] → Next.js добавляет хэш в
  `href`; при ручной проверке — жёсткое обновление.
- [Неточный `viewBox` обрежет знак] → визуальная проверка растеризацией и
  unit-проверка квадратного `viewBox`; ориентир координат указан в D1.
- [Тёмный фон `Layout.Header` по умолчанию] → явное переопределение фона в CSS
  и визуальная проверка контейнера.
- [Расхождение копий ассетов с `docs/branding/`] → критерий sha256 в tasks;
  правило синхронизации в инструкции frontend.
- [Пропуск e2e из-за окружения (нет живого backend/Chromium)] → спека
  обновляется обязательно; невозможность прогона фиксируется в brief с
  причиной, gate решает о достаточности.

## Migration Plan

Миграций данных нет. Развёртывание — пересборка образа frontend
(`make fe-build && make fe`). Откат — возврат файлов frontend к HEAD
`65452d0` и пересборка; `docs/branding/logo_mark.svg` можно оставить.
После PASS и отдельной команды пользователя на sync/архивацию planner
обновляет `## Purpose` main spec `frontend-navigation` (сейчас описывает
левое меню) — через delta Purpose не меняется.
