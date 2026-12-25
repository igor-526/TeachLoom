"""Smoke TeachLoom через официальный клиент MCP без вывода учётных данных."""

import argparse
import asyncio
import logging
import os
import subprocess
from datetime import UTC, datetime
from getpass import getpass
from urllib.parse import quote

import httpx2
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client
from mcp_types import TextContent

TOKEN_RESOURCE = "/auth/integration-token"
ME = "/api/integrations/me"


class SmokeError(Exception):
    """Сообщение о проверке без данных запроса и ответа."""


def require(condition: bool, message: str) -> None:
    if not condition:
        raise SmokeError(message)


async def check_mcp(base_url: str, token: str, *, in_url: bool, expected_error: str = "") -> None:
    endpoint = f"/t/{quote(token, safe='')}/mcp" if in_url else "/mcp"
    headers = {} if in_url else {"Authorization": f"Bearer {token}"}
    async with (
        httpx2.AsyncClient(timeout=10, headers=headers, trust_env=False) as http,
        streamable_http_client(f"{base_url.rstrip('/')}{endpoint}", http_client=http) as (read, write),
        ClientSession(read, write) as client,
    ):
        initialized = await client.initialize()
        require(
            initialized.server_info.name == "TeachLoom",
            "initialize вернул другое имя сервера",
        )
        tool = next(
            (item for item in (await client.list_tools()).tools if item.name == "whoami"),
            None,
        )
        require(
            bool(
                tool
                and tool.description
                and tool.description.isascii()
                and tool.annotations
                and tool.annotations.read_only_hint
            ),
            "У whoami нет английского описания или readOnlyHint",
        )
        result = await client.call_tool("whoami")
        if expected_error:
            require(
                result.is_error
                and any(
                    isinstance(content, TextContent) and expected_error in content.text for content in result.content
                ),
                "whoami должен вернуть ошибку с detail backend",
            )
        else:
            require(
                not result.is_error and result.structured_content == {"role": "teacher"},
                "whoami не подтвердил роль преподавателя",
            )


def teacher_session(http: httpx2.Client) -> str:
    status = http.get("/auth/status")
    require(status.status_code == 200, "Не удалось проверить парольную защиту")
    if not status.json()["enabled"]:
        return ""
    for method in ("GET", "POST", "DELETE"):
        require(
            http.request(method, TOKEN_RESOURCE).status_code == 401,
            "Запрос без сессии должен получить 401",
        )
    password = os.environ.get("PLAYWRIGHT_TEACHER_PASSWORD") or getpass("Пароль преподавателя тестового стенда: ")
    login = http.post("/auth/login", json={"password": password})
    require(login.status_code == 200, "Пароль тестового стенда отклонён")
    cookie = "; ".join(f"{name}={value}" for name, value in login.cookies.items())
    require(bool(cookie), "Сервер не выдал сессию преподавателя")
    return cookie


def check_logs(since: str, secrets: list[str]) -> None:
    for container in ("teachloom-backend-service", "teachloom-mcp-service"):
        result = subprocess.run(
            ["docker", "logs", "--since", since, container],
            capture_output=True,
            timeout=15,
            check=False,
        )
        require(result.returncode == 0, f"Не удалось проверить логи {container}")
        logs = result.stdout + result.stderr
        require(
            not any(secret.encode() in logs for secret in secrets),
            f"Секрет обнаружен в логах {container}",
        )
        if container == "teachloom-mcp-service":
            require(
                b"/t/***/mcp" in logs,
                "В журналах MCP нет маскированного пути подключения",
            )


async def lifecycle(api_url: str, mcp_url: str) -> None:
    since = datetime.now(UTC).isoformat()
    secrets = []
    wrong_token = "invalid-teachloom-smoke-token"
    for url in (api_url, mcp_url):
        health = httpx2.get(f"{url.rstrip('/')}/health", timeout=10, trust_env=False)
        require(
            health.status_code == 200 and health.json() == {"status": "ok"},
            "Один из /health недоступен",
        )
    print("Backend и MCP /health → 200", flush=True)

    with httpx2.Client(base_url=api_url, timeout=10, trust_env=False) as backend:
        cookie = teacher_session(backend)
        site_headers = {"Cookie": cookie} if cookie else {}
        backend.cookies.clear()
        status = backend.get(TOKEN_RESOURCE, headers=site_headers)
        require(status.status_code == 200, "Не удалось проверить наличие токена")
        require(
            status.json() == {"configured": False, "issued_at": None},
            "Для smoke нужен тестовый стенд без токена",
        )

        def me(token: str) -> httpx2.Response:
            return backend.get(ME, headers={"X-Integration-Token": token})

        for request in (
            backend.get(ME),
            backend.get(ME, headers=site_headers),
            me(wrong_token),
        ):
            require(
                request.status_code == 401,
                "Интеграционный API принял запрос без действующего токена",
            )
        detail = me(wrong_token).json()["detail"]
        require(
            isinstance(detail, str) and bool(detail),
            "Backend должен возвращать строковый detail",
        )

        def issue() -> str:
            response = backend.post(TOKEN_RESOURCE, headers=site_headers)
            require(response.status_code == 200, "Выпуск токена завершился ошибкой")
            data = response.json()
            token = data["token"]
            secrets.append(token)
            require(
                response.headers.get("Cache-Control") == "no-store",
                "Ответ выпуска должен иметь no-store",
            )
            status = backend.get(TOKEN_RESOURCE, headers=site_headers)
            require(
                status.status_code == 200
                and status.json() == {"configured": True, "issued_at": data["issued_at"]}
                and status.headers.get("Cache-Control") == "no-store",
                "GET не вернул безопасный статус токена и дату выпуска",
            )
            require(me(token).status_code == 200, "Backend не принял выпущенный токен")
            return token

        try:
            first = issue()
            for in_url in (False, True):
                await check_mcp(mcp_url, first, in_url=in_url)
                await check_mcp(mcp_url, wrong_token, in_url=in_url, expected_error=detail)
            print(
                "initialize, tools/list, whoami → Bearer и URL прошли, неверный токен отклонён",
                flush=True,
            )

            second = issue()
            require(
                first != second and me(first).status_code == 401,
                "Backend сохранил прежний токен после замены",
            )
            for in_url in (False, True):
                await check_mcp(mcp_url, first, in_url=in_url, expected_error=detail)
                await check_mcp(mcp_url, second, in_url=in_url)
            print(
                "Ротация → старый токен отклонён, новый действует без рестарта",
                flush=True,
            )
        finally:
            revoked = backend.delete(TOKEN_RESOURCE, headers=site_headers)
            require(
                revoked.status_code == 200 and revoked.headers.get("Cache-Control") == "no-store",
                "Не удалось отозвать тестовый токен",
            )

        status = backend.get(TOKEN_RESOURCE, headers=site_headers)
        require(
            status.status_code == 200 and status.json() == {"configured": False, "issued_at": None},
            "После отзыва статус токена должен быть пустым",
        )
        require(me(second).status_code == 401, "Backend принял отозванный токен")
        for in_url in (False, True):
            await check_mcp(mcp_url, second, in_url=in_url, expected_error=detail)
        print("Отзыв → backend и MCP отклонили токен", flush=True)

    check_logs(since, [*secrets, wrong_token, cookie] if cookie else [*secrets, wrong_token])
    print(
        "В логах обоих контейнеров нет использованных токенов, путь MCP замаскирован",
        flush=True,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--api-url", help="Базовый URL backend для полного smoke")
    parser.add_argument("--mcp-url", required=True, help="Базовый URL MCP без /mcp")
    parser.add_argument(
        "--path-token",
        action="store_true",
        help="При проверке действующего токена подключиться по URL",
    )
    args = parser.parse_args()
    # Исключения SDK клиента и HTTP-журналы могут содержать ссылку с токеном.
    logging.disable()
    try:
        with asyncio.Runner() as runner:
            if args.api_url:
                runner.run(lifecycle(args.api_url, args.mcp_url))
            else:
                runner.run(
                    check_mcp(
                        args.mcp_url,
                        getpass("Токен интеграции: "),
                        in_url=args.path_token,
                    )
                )
                print("initialize, tools/list, whoami → роль teacher")
    except SmokeError as exc:
        parser.exit(1, f"Smoke: {exc}\n")
    except (Exception, KeyboardInterrupt) as exc:
        parser.exit(1, f"Smoke завершился с ошибкой {type(exc).__name__}\n")


if __name__ == "__main__":
    main()
