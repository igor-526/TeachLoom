from pathlib import Path

import pytest
from pydantic import ValidationError

from settings import ProjectsSettings


def test_projects_path(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    assert ProjectsSettings().path == Path("/srv/PresentationMaster/output")
    monkeypatch.setenv("PROJECTS_PATH", str(tmp_path))
    assert ProjectsSettings().path == tmp_path
    for invalid in ("output", "./output", "../output", ""):
        monkeypatch.setenv("PROJECTS_PATH", invalid)
        with pytest.raises(ValidationError):
            ProjectsSettings()
