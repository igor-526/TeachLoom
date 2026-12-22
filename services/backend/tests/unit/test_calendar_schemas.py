import ast
from pathlib import Path

import pytest

SCHEMAS = Path(__file__).resolve().parents[2] / "src" / "core" / "schemas" / "api"


def imported_modules(module: str) -> set[str]:
    tree = ast.parse((SCHEMAS / f"{module}.py").read_text(encoding="utf-8"))
    names: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.ImportFrom):
            names.add("." * node.level + (node.module or ""))
        elif isinstance(node, ast.Import):
            names.update(alias.name for alias in node.names)
    return names


@pytest.mark.parametrize("module", ["calendar_workspaces", "calendar_events"])
def test_calendar_schemas_do_not_import_other_dto_modules(module: str) -> None:
    imports = imported_modules(module)
    assert not any(name.startswith(".") or name.startswith("core.schemas.api") for name in imports), imports
