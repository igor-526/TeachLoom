from typing import Protocol


class ProjectsReaderProtocol(Protocol):
    def names(self) -> list[str]: ...

    def read(self, project_name: str) -> object:
        """JSON проекта; KeyError — нет проекта, ValueError — повреждён, OSError — отказ корня."""
        ...
