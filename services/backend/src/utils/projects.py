import errno
import json
import os
import stat
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import NoReturn


def _reject_constant(value: str) -> NoReturn:
    raise ValueError(f"Недопустимое значение JSON: {value}")


@contextmanager
def _directory(path: Path | str, parent: int | None = None) -> Iterator[int]:
    descriptor = os.open(path, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=parent)
    try:
        if parent is None:
            # O_RDONLY не проверяет право поиска (x), поэтому проверяем доступ к дочерним именам на самом дескрипторе.
            os.close(os.open(".", os.O_RDONLY | os.O_DIRECTORY, dir_fd=descriptor))
        yield descriptor
    finally:
        os.close(descriptor)


def _metadata(folder: int) -> object:
    flags = os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK
    descriptor = os.open("meta.json", flags, dir_fd=folder)
    try:
        if not stat.S_ISREG(os.fstat(descriptor).st_mode):
            raise KeyError("meta.json")
        with open(descriptor, encoding="utf-8-sig", closefd=False) as stream:
            return json.load(stream, parse_constant=_reject_constant)
    finally:
        os.close(descriptor)


class FileProjectsReader:
    def __init__(self, root: Path) -> None:
        self.root = root

    def names(self) -> list[str]:
        with _directory(self.root) as root, os.scandir(root) as entries:
            return [entry.name for entry in entries if entry.is_dir(follow_symlinks=False)]

    def read(self, project_name: str) -> object:
        with _directory(self.root) as root:
            try:
                with _directory(project_name, root) as folder:
                    return _metadata(folder)
            except OSError as error:
                if error.errno in (errno.ENOENT, errno.ENOTDIR, errno.ELOOP, errno.ENXIO, errno.ENAMETOOLONG):
                    raise KeyError(project_name) from error
                raise ValueError("Ошибка чтения проекта") from error
