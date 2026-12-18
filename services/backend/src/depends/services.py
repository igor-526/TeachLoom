"""Фабрики зависимостей доменных сервисов."""

from typing import Annotated

from fastapi import Depends

from core.protocols.utils import ProjectsReaderProtocol
from core.services import ProjectsService
from depends.utils import get_projects_reader


def get_projects_service(reader: Annotated[ProjectsReaderProtocol, Depends(get_projects_reader)]) -> ProjectsService:
    return ProjectsService(reader)
