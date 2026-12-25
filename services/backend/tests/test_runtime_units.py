import ast
import runpy
from contextlib import nullcontext
from datetime import UTC
from pathlib import Path
from typing import Any
from unittest.mock import AsyncMock, Mock
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import CheckConstraint, Column, MetaData, String, Table

from core.entities import Entity, SoftDeleteMixin, TimeStampMixin
from core.schemas.baseschema import BaseSchema
from main import app
from repositories import AbstractRepository
from settings import Settings
from utils import configure_sentry as sentry_module
from utils import database
from utils.basemodel import metadata, soft_delete_columns, timestamp_columns, uuid_pk

SOURCE = Path(__file__).resolve().parents[1] / "src"


def isolated_settings(**values: Any) -> Settings:
    params: dict[str, Any] = {"_env_file": None, **values}
    return Settings(**params)


def test_settings_defaults_and_database_url() -> None:
    settings = isolated_settings()

    assert settings.app_title == "TeachLoom"
    assert settings.database_url == "postgresql+asyncpg://app:app@localhost:5432/teachloom"
    assert settings.sentry_enabled is False


def test_settings_cors_parsing() -> None:
    assert isolated_settings(CORS_ORIGINS="").cors_origins == isolated_settings().cors_origins
    assert isolated_settings(CORS_ORIGINS="https://a.test, https://b.test").cors_origins == [
        "https://a.test",
        "https://b.test",
    ]
    assert isolated_settings(CORS_ORIGINS='["https://c.test"]').cors_origins == ["https://c.test"]
    with pytest.raises(ValidationError):
        isolated_settings(CORS_ORIGINS='{"not": "a list"}')


def test_settings_require_sentry_dsn_and_validate_sample_rate() -> None:
    with pytest.raises(ValidationError, match="SENTRY_DSN is required"):
        isolated_settings(sentry_enabled=True)
    for sample_rate in (-0.01, 1.01):
        with pytest.raises(ValidationError):
            isolated_settings(sentry_traces_sample_rate=sample_rate)
    assert isolated_settings(sentry_enabled=True, sentry_dsn="https://test@example.invalid/1").sentry_enabled


def test_sentry_configure_disabled(monkeypatch: pytest.MonkeyPatch) -> None:
    initialize = Mock()
    monkeypatch.setattr(sentry_module.sentry_sdk, "init", initialize)
    monkeypatch.setattr(sentry_module.settings, "sentry_enabled", False)

    sentry_module.configure_sentry()

    initialize.assert_not_called()


def test_sentry_configure_enabled(monkeypatch: pytest.MonkeyPatch) -> None:
    initialize = Mock()
    monkeypatch.setattr(sentry_module.sentry_sdk, "init", initialize)
    monkeypatch.setattr(sentry_module.settings, "sentry_enabled", True)
    monkeypatch.setattr(sentry_module.settings, "sentry_dsn", "https://test@example.invalid/1")
    monkeypatch.setattr(sentry_module.settings, "sentry_environment", "unit-test")
    monkeypatch.setattr(sentry_module.settings, "sentry_release", "unit-version")
    monkeypatch.setattr(sentry_module.settings, "sentry_traces_sample_rate", 0.25)

    sentry_module.configure_sentry()

    kwargs = initialize.call_args.kwargs
    assert kwargs["dsn"] == "https://test@example.invalid/1"
    assert kwargs["environment"] == "unit-test"
    assert kwargs["release"] == "unit-version"
    assert kwargs["traces_sample_rate"] == 0.25
    assert len(kwargs["integrations"]) == 2
    assert "x-integration-token" in kwargs["data_collection"]["http_headers"]["request"]["terms"]
    assert kwargs["data_collection"]["stack_frame_variables"] is False
    assert kwargs["data_collection"]["http_bodies"] == []


def test_lifespan_closes_database(monkeypatch: pytest.MonkeyPatch) -> None:
    close = AsyncMock()
    monkeypatch.setattr("main.close_database", close)

    with TestClient(app) as client:
        assert client.get("/health").status_code == 200

    close.assert_awaited_once()


@pytest.mark.parametrize("failure", [False, True])
async def test_database_session_transaction(failure: bool, monkeypatch: pytest.MonkeyPatch) -> None:
    session = Mock(commit=AsyncMock(), rollback=AsyncMock())
    context = AsyncMock()
    context.__aenter__.return_value = session
    monkeypatch.setattr(database, "SessionFactory", Mock(return_value=context))
    sessions = database.get_session()

    assert await anext(sessions) is session
    if failure:
        with pytest.raises(ValueError, match="unit failure"):
            await sessions.athrow(ValueError("unit failure"))
        session.rollback.assert_awaited_once()
        session.commit.assert_not_awaited()
    else:
        with pytest.raises(StopAsyncIteration):
            await anext(sessions)
        session.commit.assert_awaited_once()
        session.rollback.assert_not_awaited()
    context.__aexit__.assert_awaited_once()


async def test_database_commit_failure_rolls_back(monkeypatch: pytest.MonkeyPatch) -> None:
    session = Mock(commit=AsyncMock(side_effect=RuntimeError("commit failed")), rollback=AsyncMock())
    context = AsyncMock()
    context.__aenter__.return_value = session
    monkeypatch.setattr(database, "SessionFactory", Mock(return_value=context))
    sessions = database.get_session()
    await anext(sessions)

    with pytest.raises(RuntimeError, match="commit failed"):
        await anext(sessions)

    session.rollback.assert_awaited_once()


async def test_database_close(monkeypatch: pytest.MonkeyPatch) -> None:
    engine = Mock(dispose=AsyncMock())
    monkeypatch.setattr(database, "engine", engine)

    await database.close_database()

    engine.dispose.assert_awaited_once()


@pytest.mark.parametrize("offline", [False, True])
def test_migrations_without_database(offline: bool, monkeypatch: pytest.MonkeyPatch) -> None:
    import logging.config

    import alembic
    import sqlalchemy.ext.asyncio

    configuration = Mock(config_file_name="unit-alembic.ini", config_ini_section="alembic")
    configuration.get_section.return_value = {"sqlalchemy.url": "unit-url"}
    context = Mock(config=configuration)
    context.is_offline_mode.return_value = offline
    context.begin_transaction.side_effect = nullcontext
    monkeypatch.setattr(alembic, "context", context)
    configure_logging = Mock()
    monkeypatch.setattr(logging.config, "fileConfig", configure_logging)
    connection = Mock()

    async def run_sync(callback: Any) -> None:
        callback(connection)

    connection.run_sync = AsyncMock(side_effect=run_sync)
    connection_context = AsyncMock()
    connection_context.__aenter__.return_value = connection
    engine = Mock(connect=Mock(return_value=connection_context), dispose=AsyncMock())
    engine_factory = Mock(return_value=engine)
    monkeypatch.setattr(sqlalchemy.ext.asyncio, "async_engine_from_config", engine_factory)

    runpy.run_path(str(SOURCE / "migration" / "env.py"))

    configuration.set_main_option.assert_called_once_with("sqlalchemy.url", database.settings.database_url)
    configure_logging.assert_called_once_with("unit-alembic.ini")
    context.run_migrations.assert_called_once()
    if offline:
        engine_factory.assert_not_called()
        context.configure.assert_called_once_with(
            url=database.settings.database_url, target_metadata=metadata, literal_binds=True
        )
    else:
        engine_factory.assert_called_once()
        context.configure.assert_called_once_with(connection=connection, target_metadata=metadata)
        engine.dispose.assert_awaited_once()


def test_initial_migration() -> None:
    migration = runpy.run_path(str(SOURCE / "migration" / "versions" / "20261217_0001_initial.py"))

    assert migration["revision"] == "20261217_0001"
    assert migration["down_revision"] is None
    assert migration["upgrade"]() is None
    assert migration["downgrade"]() is None


def test_access_sessions_migration(monkeypatch: pytest.MonkeyPatch) -> None:
    import alembic

    op = Mock()
    monkeypatch.setattr(alembic, "op", op)
    migration = runpy.run_path(str(SOURCE / "migration" / "versions" / "20261221_0003_access_sessions.py"))

    assert migration["revision"] == "20261221_0003"
    assert migration["down_revision"] == "20261218_0002"

    migration["upgrade"]()
    table_name, *columns = op.create_table.call_args.args
    assert table_name == "access_sessions"
    by_name = {column.name: column for column in columns}
    assert set(by_name) == {
        "id",
        "project_access_id",
        "started_at",
        "last_seen_at",
        "first_ip",
        "last_ip",
        "user_agent",
        "ping_count",
    }
    foreign_key = next(iter(by_name["project_access_id"].foreign_keys))
    assert foreign_key.target_fullname == "project_accesses.id"
    assert foreign_key.ondelete == "RESTRICT"
    assert by_name["first_ip"].type.length == 45
    assert by_name["user_agent"].type.length == 512
    op.create_index.assert_called_once_with(
        "ix_access_sessions_project_access_id_last_seen_at",
        "access_sessions",
        ["project_access_id", "last_seen_at"],
        unique=False,
    )

    migration["downgrade"]()
    op.drop_index.assert_called_once_with(
        "ix_access_sessions_project_access_id_last_seen_at", table_name="access_sessions"
    )
    op.drop_table.assert_called_once_with("access_sessions")


def test_entities_and_schemas() -> None:
    assert Entity().id != Entity().id
    assert TimeStampMixin().created_at.tzinfo == UTC
    assert TimeStampMixin().updated_at is None
    assert SoftDeleteMixin().is_deleted is False
    assert SoftDeleteMixin().deleted_at is None
    assert BaseSchema.model_config["from_attributes"]
    assert BaseSchema.model_config["populate_by_name"]


def test_basemodel_column_helpers() -> None:
    pk = uuid_pk()
    created_at, updated_at = timestamp_columns()
    is_deleted, deleted_at = soft_delete_columns()

    assert pk.name == "id" and pk.primary_key
    assert (created_at.name, updated_at.name) == ("created_at", "updated_at")
    assert (is_deleted.name, deleted_at.name) == ("is_deleted", "deleted_at")


async def test_abstract_repository_crud() -> None:
    class SampleEntity(Entity, TimeStampMixin, SoftDeleteMixin):
        name: str

    local_meta = MetaData()
    sample_table = Table(
        "sample",
        local_meta,
        uuid_pk(),
        Column("name", String(64), nullable=False),
        *timestamp_columns(),
        *soft_delete_columns(),
    )

    class SampleRepository(AbstractRepository[SampleEntity]):
        table = sample_table
        entity = SampleEntity

    entity = SampleEntity(name="test")
    row = entity.model_dump()
    result = Mock()
    result.mappings.return_value.all.return_value = [row]
    result.mappings.return_value.first.return_value = row
    session = Mock(execute=AsyncMock(return_value=result), flush=AsyncMock())
    repo = SampleRepository(session)

    assert await repo.get_all(limit=10, offset=0) == [entity]
    assert await repo.get_by_id(entity.id) == entity
    assert await repo.get_by_ids([]) == {}
    assert await repo.get_by_ids([entity.id]) == {entity.id: entity}
    assert await repo.create(entity) is entity
    assert await repo.bulk_create([]) == []
    assert await repo.bulk_create([entity]) == [entity]
    await repo.update(entity)
    assert entity.updated_at is not None
    await repo.delete(entity.id)
    await repo.bulk_delete([entity.id])
    await repo.soft_delete(entity.id)
    await repo.restore(entity.id)

    result.mappings.return_value.first.return_value = None
    assert await repo.get_by_id(uuid4()) is None

    plain_table = Table("plain", local_meta, uuid_pk())

    class PlainEntity(Entity):
        pass

    class PlainRepository(AbstractRepository[PlainEntity]):
        table = plain_table
        entity = PlainEntity

    with pytest.raises(NotImplementedError):
        await PlainRepository(session).soft_delete(uuid4())


def test_models_have_no_check_constraints() -> None:
    import models  # noqa: F401

    for table in metadata.tables.values():
        assert not [c for c in table.constraints if isinstance(c, CheckConstraint)]


def test_services_depend_on_repository_protocols() -> None:
    services_root = SOURCE / "core" / "services"
    for path in services_root.glob("*.py"):
        tree = ast.parse(path.read_text(), filename=str(path))
        for node in ast.walk(tree):
            if isinstance(node, ast.ImportFrom) and node.module and node.module.startswith("repositories"):
                raise AssertionError(f"{path.name} imports {node.module}")
            if isinstance(node, ast.Import):
                for alias in node.names:
                    if alias.name.startswith("repositories"):
                        raise AssertionError(f"{path.name} imports {alias.name}")
            if isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute) and node.func.attr == "commit":
                raise AssertionError(f"{path.name} calls .commit()")
            if isinstance(node, ast.Attribute) and node.attr == "session":
                raise AssertionError(f"{path.name} touches .session")
