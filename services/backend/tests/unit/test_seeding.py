import json
from pathlib import Path
from types import TracebackType
from typing import Any, cast
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.dialects import postgresql
from sqlalchemy.ext.asyncio import AsyncSession

from core.entities import UserSetting
from core.protocols.repositories import BaseRepositoryProtocol, CalendarWorkspaceRepositoryProtocol
from core.services.calendar_workspace_service import MAIN_WORKSPACE_ID, MAIN_WORKSPACE_NAME
from main import app
from repositories.seeding_lock_repository import SEEDING_LOCK_KEY
from settings import Settings, settings
from utils import seeding
from utils.seeding import CALENDAR_WORKSPACES_SEED_PATH, read_calendar_workspaces, run_seeding

WORKSPACE_ID = uuid4()
OTHER_ID = uuid4()
LOCK_SQL = f"SELECT pg_advisory_xact_lock({SEEDING_LOCK_KEY}) AS pg_advisory_xact_lock_1"


def _write(tmp_path: Path, rows: list[Any], name: str = "seed.json") -> Path:
    path = tmp_path / name
    path.write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
    return path


def test_read_calendar_workspaces_returns_entities(tmp_path: Path) -> None:
    rows = [{"id": str(WORKSPACE_ID), "name": " Основной "}, {"id": str(OTHER_ID), "name": "Школа"}]
    workspaces = read_calendar_workspaces(_write(tmp_path, rows))
    assert [(item.id, item.name, item.is_deleted) for item in workspaces] == [
        (WORKSPACE_ID, "Основной", False),
        (OTHER_ID, "Школа", False),
    ]


@pytest.mark.parametrize("id_fields", [{}, {"id": None}, {"id": 123}, {"id": "not-a-uuid"}])
def test_seed_requires_explicit_uuid(tmp_path: Path, id_fields: dict[str, object]) -> None:
    rows = [{"id": str(WORKSPACE_ID), "name": "Основной"}, {**id_fields, "name": "Без UUID"}]
    with pytest.raises(ValueError, match="seed.json, запись 2: требуется явный UUID в поле id"):
        read_calendar_workspaces(_write(tmp_path, rows))


def test_seed_rejects_non_object_row(tmp_path: Path) -> None:
    with pytest.raises(ValueError, match="запись 1: требуется явный UUID"):
        read_calendar_workspaces(_write(tmp_path, [str(WORKSPACE_ID)]))


def test_seed_entity_id_must_match_json(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    workspace_type = seeding.CalendarWorkspace

    class Mismatch:
        @staticmethod
        def model_validate(row: dict[str, Any]) -> Any:
            return workspace_type(name=row["name"])

    monkeypatch.setattr(seeding, "CalendarWorkspace", Mismatch)
    with pytest.raises(ValueError, match="запись 1: id сущности не совпадает с UUID из JSON"):
        read_calendar_workspaces(_write(tmp_path, [{"id": str(WORKSPACE_ID), "name": "Основной"}]))


def test_seed_source_matches_main_workspace_constants() -> None:
    rows = json.loads(CALENDAR_WORKSPACES_SEED_PATH.read_text(encoding="utf-8"))
    assert rows == [{"id": str(MAIN_WORKSPACE_ID), "name": MAIN_WORKSPACE_NAME}]
    [workspace] = read_calendar_workspaces(CALENDAR_WORKSPACES_SEED_PATH)
    assert (workspace.id, workspace.name) == (MAIN_WORKSPACE_ID, MAIN_WORKSPACE_NAME)


class FakeTransaction:
    def __init__(self, log: list[str]) -> None:
        self.log = log

    async def __aenter__(self) -> None:
        self.log.append("begin")

    async def __aexit__(
        self, exc_type: type[BaseException] | None, exc: BaseException | None, tb: TracebackType | None
    ) -> None:
        self.log.append("rollback" if exc_type else "commit")


class FakeSession:
    def __init__(self, log: list[str], *, fail_on: str | None = None) -> None:
        self.log = log
        self.fail_on = fail_on
        self.statements: list[Any] = []

    async def __aenter__(self) -> FakeSession:
        self.log.append("open")
        return self

    async def __aexit__(self, *exc_info: object) -> None:
        self.log.append("close")

    def begin(self) -> FakeTransaction:
        return FakeTransaction(self.log)

    async def flush(self) -> None:
        self.log.append("flush")

    async def execute(self, stmt: Any) -> Any:
        sql = str(stmt.compile(dialect=postgresql.dialect()))
        self.statements.append(stmt)
        if sql.startswith("SELECT user_settings"):
            self.log.append("read-setting")
            result = MagicMock()
            result.mappings.return_value.first.return_value = None
            return result
        self.log.append("lock" if "pg_advisory_xact_lock" in sql else "upsert" if sql.startswith("INSERT") else sql)
        if self.fail_on and self.fail_on in self.log[-1]:
            raise RuntimeError("ошибка записи")


async def test_run_seeding_single_transaction_under_lock() -> None:
    log: list[str] = []
    session = FakeSession(log)
    await run_seeding(session_factory=lambda: cast(AsyncSession, session))
    assert log == ["open", "begin", "lock", "upsert", "read-setting", "upsert", "flush", "commit", "close"]
    params = session.statements[3].compile(dialect=postgresql.dialect()).params
    assert params["key"] == "calendar.event_statuses" and params["value"] == []
    assert str(params["id"]) == "00000000-0000-4000-8000-000000000015"
    assert params["name"] == "Статусы занятий в календаре"
    lock_stmt = session.statements[0].compile(dialect=postgresql.dialect(), compile_kwargs={"literal_binds": True})
    assert str(lock_stmt) == LOCK_SQL
    params = session.statements[1].compile(dialect=postgresql.dialect()).params
    assert (params["id_m0"], params["name_m0"]) == (MAIN_WORKSPACE_ID, MAIN_WORKSPACE_NAME)


async def test_run_seeding_write_error_rolls_back() -> None:
    log: list[str] = []
    with pytest.raises(RuntimeError, match="ошибка записи"):
        await run_seeding(session_factory=lambda: cast(AsyncSession, FakeSession(log, fail_on="upsert")))
    assert log == ["open", "begin", "lock", "upsert", "rollback", "close"]


async def test_run_seeding_source_error_rolls_back_after_lock(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    log: list[str] = []
    monkeypatch.setattr(seeding, "CALENDAR_WORKSPACES_SEED_PATH", _write(tmp_path, [{"name": "Без UUID"}]))
    with pytest.raises(ValueError, match="требуется явный UUID"):
        await run_seeding(session_factory=lambda: cast(AsyncSession, FakeSession(log)))
    assert log == ["open", "begin", "lock", "rollback", "close"]


async def test_run_seeding_lock_error_skips_write() -> None:
    log: list[str] = []
    with pytest.raises(RuntimeError, match="ошибка записи"):
        await run_seeding(session_factory=lambda: cast(AsyncSession, FakeSession(log, fail_on="lock")))
    assert log == ["open", "begin", "lock", "rollback", "close"]


def test_seeding_enabled_setting(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("SEEDING_ENABLED", raising=False)
    assert Settings(_env_file=None).seeding_enabled is True  # type: ignore[call-arg]
    assert Settings.model_fields["seeding_enabled"].description
    monkeypatch.setenv("SEEDING_ENABLED", "false")
    assert Settings(_env_file=None).seeding_enabled is False  # type: ignore[call-arg]


@pytest.mark.parametrize("enabled", [True, False])
def test_lifespan_runs_seeding_when_enabled(enabled: bool, monkeypatch: pytest.MonkeyPatch) -> None:
    seeding_mock = AsyncMock()
    monkeypatch.setattr("main.run_seeding", seeding_mock)
    monkeypatch.setattr("main.close_database", AsyncMock())
    monkeypatch.setattr(settings, "seeding_enabled", enabled)

    with TestClient(app) as client:
        assert client.get("/health").status_code == 200

    if enabled:
        seeding_mock.assert_awaited_once_with()
    else:
        seeding_mock.assert_not_awaited()


def test_lifespan_aborts_startup_when_seeding_fails(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("main.run_seeding", AsyncMock(side_effect=RuntimeError("ошибка сидирования")))
    monkeypatch.setattr(settings, "seeding_enabled", True)
    with pytest.raises(RuntimeError, match="ошибка сидирования"), TestClient(app):
        pass


def test_core_does_not_depend_on_seeding() -> None:
    core_dir = Path(__file__).parents[2] / "src" / "core"
    sources = "\n".join(path.read_text(encoding="utf-8") for path in core_dir.rglob("*.py"))
    assert "import seeds" not in sources and "from seeds" not in sources
    assert "utils.seeding" not in sources and "upsert" not in sources


def test_base_repository_protocol_has_no_seeding_methods() -> None:
    assert not hasattr(BaseRepositoryProtocol, "upsert_many")
    assert not hasattr(CalendarWorkspaceRepositoryProtocol, "upsert_many")


async def test_existing_setting_is_preserved_and_conflicting_uuid_rolls_back(monkeypatch: pytest.MonkeyPatch) -> None:
    repo = AsyncMock()
    source = json.loads(seeding.USER_SETTINGS_SEED_PATH.read_text(encoding="utf-8"))[0]
    existing = UserSetting.model_validate({**source, "value": [{"name": "Сохранить"}]})
    repo.get_by_key.return_value = existing
    monkeypatch.setattr(seeding, "UserSettingRepository", lambda session: repo)
    log: list[str] = []
    await run_seeding(session_factory=lambda: cast(AsyncSession, FakeSession(log)))
    assert log[-2:] == ["commit", "close"]
    assert existing.value == [{"name": "Сохранить"}]
    existing.id = uuid4()
    with pytest.raises(ValueError, match="UUID настройки"):
        await run_seeding(session_factory=lambda: cast(AsyncSession, FakeSession(log)))
    assert log[-2:] == ["rollback", "close"]
    repo.create.assert_not_awaited()
    repo.update.assert_not_awaited()
