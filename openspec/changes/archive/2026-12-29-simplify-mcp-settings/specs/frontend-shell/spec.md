# Spec Delta

## ADDED Requirements

### Requirement: Конфигурация базового URL MCP

Клиентский слой SHALL выбирать базовый URL MCP по `NEXT_PUBLIC_MCP_BASE_URL` после удаления крайних пробелов. Явный URL имеет приоритет и нормализуется удалением всех завершающих слешей. Значение `auto` распознаётся без учёта регистра и MUST использовать протокол и имя хоста frontend с префиксом `mcp.` без его дублирования. Режим применяет проверки браузера, протокола и имени хоста из автоопределения API. При пустой или отсутствующей переменной база определяется по адресу API.

#### Scenario: Автоопределение поддомена MCP
- **WHEN** задано `NEXT_PUBLIC_MCP_BASE_URL=auto`, а frontend открыт по `https://teachloom.devil-on-the-wheel.ru`
- **THEN** база MCP равна `https://mcp.teachloom.devil-on-the-wheel.ru` независимо от базы API

#### Scenario: Уже есть префикс MCP
- **WHEN** задано `NEXT_PUBLIC_MCP_BASE_URL=" AUTO "`, а frontend открыт по `http://mcp.teachloom.devil-on-the-wheel.ru:3400/settings`
- **THEN** база MCP равна `http://mcp.teachloom.devil-on-the-wheel.ru`, без порта, пути и повторного префикса

#### Scenario: Автоопределение вне браузера или с неподдерживаемым адресом
- **WHEN** выбран режим MCP `auto` при отсутствии браузерного адреса, при протоколе кроме HTTP и HTTPS или при хосте из запрещённых для режима API `auto` (пустой хост, `localhost`, `localhost.localdomain`, IPv4, IPv6 или имя без точки)
- **THEN** вычисление завершается явной ошибкой для `NEXT_PUBLIC_MCP_BASE_URL=auto`

#### Scenario: Явная база MCP
- **WHEN** задано `NEXT_PUBLIC_MCP_BASE_URL=" https://mcp.example.com/// "`
- **THEN** база MCP равна `https://mcp.example.com` независимо от настроек API и адреса frontend

#### Scenario: Выбор базы по локальному API
- **WHEN** переменная MCP отсутствует, пуста или содержит только пробелы, а хост API равен `localhost`, `localhost.localdomain`, `127.0.0.1` или `[::1]`
- **THEN** база MCP равна `http://127.0.0.1:8411`

#### Scenario: Выбор базы по остальным адресам API
- **WHEN** переменная MCP отсутствует, пуста или содержит только пробелы, а адрес API имеет другой хост
- **THEN** база MCP равна origin вычисленного адреса API, включая схему, хост и нестандартный порт
