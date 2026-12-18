"""Фабрики зависимостей утилит и инфраструктурных адаптеров."""

from core.protocols.utils import ProjectsReaderProtocol
from settings import projects_settings
from utils.projects import FileProjectsReader


def get_projects_reader() -> ProjectsReaderProtocol:
    return FileProjectsReader(projects_settings.path)
