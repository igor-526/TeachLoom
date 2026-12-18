import re
from importlib import import_module
from inspect import getmembers, isclass
from pkgutil import walk_packages

import pytest
from pydantic import BaseModel

from core import entities, schemas


def model_classes() -> list[type[BaseModel]]:
    models: list[type[BaseModel]] = []
    for package in (entities, schemas):
        modules = [package.__name__, *(info.name for info in walk_packages(package.__path__, package.__name__ + "."))]
        for name in modules:
            for _, candidate in getmembers(import_module(name), isclass):
                if candidate.__module__ == name and issubclass(candidate, BaseModel):
                    models.append(candidate)
    return models


@pytest.mark.parametrize("model", model_classes())
def test_model_descriptions(model: type[BaseModel]) -> None:
    assert re.search("[А-Яа-яЁё]", model.__dict__.get("__doc__") or ""), model.__name__
    properties = model.model_json_schema()["properties"]
    for name, field in model.model_fields.items():
        assert re.search("[А-Яа-яЁё]", field.description or ""), f"{model.__name__}.{name}"
        assert properties[field.alias or name]["description"] == field.description
