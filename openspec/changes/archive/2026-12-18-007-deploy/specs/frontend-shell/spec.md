## MODIFIED Requirements

### Requirement: Конфигурация базового URL backend API
Клиентский слой SHALL читать базовый адрес API из `NEXT_PUBLIC_API_BASE_URL`, удалять завершающие символы `/` и завершаться явной ошибкой при пустом или незаданном значении. При значении `auto` (регистронезависимо) клиентский слой MUST вычислять адрес API из текущего `window.location` браузера как `${protocol}//api.${hostname}` (без повторного добавления префикса `api.`) и завершаться явной ошибкой при вызове вне браузера (SSR), на `localhost` или IP-адресе.

#### Scenario: Валидный базовый URL с завершающим слешем
- **WHEN** передан `NEXT_PUBLIC_API_BASE_URL="http://127.0.0.1:8400/"`
- **THEN** возвращается нормализованный адрес `"http://127.0.0.1:8400"`

#### Scenario: Автоопределение поддомена api для домена приложения
- **WHEN** передан `NEXT_PUBLIC_API_BASE_URL="auto"` и `window.location` имеет `protocol="https:"`, `hostname="teachloom.devil-on-the-wheel.ru"`
- **THEN** возвращается `"https://api.teachloom.devil-on-the-wheel.ru"`

#### Scenario: Автоопределение без двойного префикса api
- **WHEN** передан `NEXT_PUBLIC_API_BASE_URL="AUTO"` и `window.location` имеет `protocol="https:"`, `hostname="api.teachloom.devil-on-the-wheel.ru"`
- **THEN** возвращается `"https://api.teachloom.devil-on-the-wheel.ru"`

#### Scenario: Автоопределение на неподдерживаемом хосте или вне браузера
- **WHEN** передан `NEXT_PUBLIC_API_BASE_URL="auto"` при отсутствии `window.location`, либо `hostname` равен `localhost`, IPv4 (`127.0.0.1`), IPv6 (`::1`) или хосту без точки
- **THEN** выбрасывается явная ошибка с пояснением, что режим `auto` требует доменного имени в браузере

#### Scenario: Отсутствующий или пустой базовый URL
- **WHEN** `NEXT_PUBLIC_API_BASE_URL` не задан или состоит из пробелов
- **THEN** выбрасывается ошибка с указанием необходимости задать `NEXT_PUBLIC_API_BASE_URL`
