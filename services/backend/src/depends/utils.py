"""Фабрики зависимостей утилит и инфраструктурных адаптеров."""

from core.protocols.utils import ProjectsReaderProtocol, SecurityProtocol
from settings import auth_settings, projects_settings
from utils.projects import FileProjectsReader
from utils.security import JwtSecurity


def get_projects_reader() -> ProjectsReaderProtocol:
    return FileProjectsReader(projects_settings.path)


def get_security() -> SecurityProtocol | None:
    if not auth_settings.is_enabled:
        return None
    return JwtSecurity(
        secret_key=auth_settings.secret_key.get_secret_value(),
        algorithm=auth_settings.jwt_algorithm,
        access_token_expires_in_minutes=auth_settings.access_token_expires_in_minutes,
        refresh_token_expires_in_days=auth_settings.refresh_token_expires_in_days,
    )
