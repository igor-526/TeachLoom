from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Path, Query

from api.responses import UNAUTHORIZED_RESPONSE
from core.schemas.api import (
    StudentCard,
    StudentDeleteResponse,
    StudentDetail,
    StudentTreeSection,
    StudentWriteRequest,
)
from core.services import StudentService
from depends.auth import require_teacher_access
from depends.services import get_student_service

router = APIRouter(
    prefix="/students",
    tags=["Students"],
    dependencies=[Depends(require_teacher_access)],
    responses=UNAUTHORIZED_RESPONSE,
)


@router.get("")
async def list_students(
    service: Annotated[StudentService, Depends(get_student_service)],
) -> list[StudentCard]:
    return await service.list_students()


# Объявлен раньше GET /students/{student_id}: иначе "tree" разбирается как UUID и маршрут отвечает 400.
@router.get("/tree")
async def get_students_tree(
    service: Annotated[StudentService, Depends(get_student_service)],
    search: Annotated[
        str | None,
        Query(
            description=(
                "Поиск по словам ФИО (до 200 символов): каждое слово — подстрока фамилии, имени или отчества "
                "без учёта регистра и различия «ё»/«е»; пустое значение выключает поиск"
            ),
        ),
    ] = None,
) -> list[StudentTreeSection]:
    return await service.get_tree(search)


@router.get("/{student_id}")
async def get_student(
    student_id: Annotated[UUID, Path(description="Идентификатор ученика")],
    service: Annotated[StudentService, Depends(get_student_service)],
) -> StudentDetail:
    return await service.get_student(student_id)


@router.post("")
async def create_student(
    payload: StudentWriteRequest,
    service: Annotated[StudentService, Depends(get_student_service)],
) -> StudentDetail:
    return await service.create_student(payload)


@router.post("/{student_id}")
async def update_student(
    student_id: Annotated[UUID, Path(description="Идентификатор ученика")],
    payload: StudentWriteRequest,
    service: Annotated[StudentService, Depends(get_student_service)],
) -> StudentDetail:
    return await service.update_student(student_id, payload)


@router.delete("/{student_id}")
async def delete_student(
    student_id: Annotated[UUID, Path(description="Идентификатор ученика")],
    service: Annotated[StudentService, Depends(get_student_service)],
) -> StudentDeleteResponse:
    return await service.delete_student(student_id)
