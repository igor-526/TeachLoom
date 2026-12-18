from pydantic import ConfigDict, Field

from core.schemas.baseschema import BaseSchema


class ProjectChange(BaseSchema):
    """Одна запись авторской истории проекта."""

    model_config = ConfigDict(extra="allow")
    dt: str = Field(default=..., description="Дата изменения без преобразования исходной строки")
    description: str = Field(default=..., description="Что изменилось в этой редакции занятия")


class ProjectCard(BaseSchema):
    """Карточка проекта для списка без материалов и истории изменений."""

    model_config = ConfigDict(extra="allow")
    project_name: str = Field(default=..., description="Полное имя папки для запроса подробной карточки проекта")
    presentation_url: str = Field(
        default=...,
        description="Канонический URL презентации без токена, сформированный на базе PRESENTATIONS_BASE_URL",
    )
    name: str = Field(default=..., description="Отображаемое название занятия, не обязательно уникальное")
    description: str = Field(default=..., description="Содержание занятия по данным автора")
    created_at: str = Field(default=..., description="Дата создания в исходном формате метафайла")
    updated_at: str = Field(default=..., description="Дата последнего обновления в исходном формате метафайла")


class ProjectDetail(ProjectCard):
    """Подробная карточка проекта с историей изменений без материалов."""

    changes: list[ProjectChange] = Field(
        default=...,
        description="Записи авторской истории изменений в исходном порядке метафайла",
    )
