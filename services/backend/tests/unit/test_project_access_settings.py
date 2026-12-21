import pytest
from pydantic import ValidationError

from settings import ProjectAccessSettings


def test_project_access_settings_defaults() -> None:
    cfg = ProjectAccessSettings()
    assert cfg.presentations_base_url == "http://127.0.0.1:8480"
    assert cfg.teacher_ticket_ttl_seconds == 60
    assert cfg.access_session_ttl_minutes == 30


def test_project_access_settings_normalization(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PRESENTATIONS_BASE_URL", "  https://slides.example.com///  ")
    monkeypatch.setenv("TEACHER_TICKET_TTL_SECONDS", "120")
    cfg = ProjectAccessSettings()
    assert cfg.presentations_base_url == "https://slides.example.com"
    assert cfg.teacher_ticket_ttl_seconds == 120


@pytest.mark.parametrize(
    "invalid_url",
    ["", "   ", "ftp://slides.example.com", "slides.example.com", "http://", "https://", "javascript:alert(1)"],
)
def test_project_access_settings_invalid_url(monkeypatch: pytest.MonkeyPatch, invalid_url: str) -> None:
    monkeypatch.setenv("PRESENTATIONS_BASE_URL", invalid_url)
    with pytest.raises(ValidationError):
        ProjectAccessSettings()


@pytest.mark.parametrize("invalid_ttl", ["9", "0", "-1", "601", "abc"])
def test_project_access_settings_invalid_ttl(monkeypatch: pytest.MonkeyPatch, invalid_ttl: str) -> None:
    monkeypatch.setenv("TEACHER_TICKET_TTL_SECONDS", invalid_ttl)
    with pytest.raises(ValidationError):
        ProjectAccessSettings()


def test_access_session_ttl_from_env(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("ACCESS_SESSION_TTL_MINUTES", "45")
    assert ProjectAccessSettings().access_session_ttl_minutes == 45


@pytest.mark.parametrize("invalid_ttl", ["2", "4", "1441", "0", "abc"])
def test_access_session_ttl_out_of_range(monkeypatch: pytest.MonkeyPatch, invalid_ttl: str) -> None:
    monkeypatch.setenv("ACCESS_SESSION_TTL_MINUTES", invalid_ttl)
    with pytest.raises(ValidationError):
        ProjectAccessSettings()
