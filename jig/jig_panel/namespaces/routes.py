# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)
"""The routes of the panel's namespaces: list, create, edit, delete, pick."""

from __future__ import annotations

from dataclasses import asdict

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from jig.common.config import ConfigManager, NamespacesConfig
from jig.jig_panel.namespaces.field_options import (
    FieldOptionsError,
    ModuleRunner,
    list_field_options,
    project_module_runner,
)
from jig.jig_panel.namespaces.namespace_store import (
    NamespaceError,
    NamespaceNotFoundError,
    NamespaceStore,
)
from jig.jig_panel.stand_file import stand_storage_directory

router = APIRouter()

NAMESPACES_FILE_NAME = "namespaces.json"


class NamespaceBody(BaseModel):
    """A namespace as the panel sends it: its name and its values."""

    name: str
    values: dict[str, str] = {}


class FieldOptionsBody(BaseModel):
    """The values typed so far in the form of a namespace."""

    values: dict[str, str] = {}


def namespaces_config() -> NamespacesConfig:
    """The namespaces settings of the test project."""
    return ConfigManager().config.namespaces


def namespace_store() -> NamespaceStore:
    """The namespaces of this stand: `<storage_path>/namespaces.json`."""
    return NamespaceStore(
        stand_storage_directory() / NAMESPACES_FILE_NAME,
        namespaces_config().fields,
    )


def module_runner() -> ModuleRunner:
    """Runs a module of the test project, in its tests directory."""
    return project_module_runner(ConfigManager().tests_path)


def current_namespace_start_args() -> dict[str, str]:
    """What the current namespace hands a run; nothing when there is none."""
    if not namespaces_config().enabled:
        return {}
    current = namespace_store().current()
    return current.start_args() if current else {}


@router.get("/api/namespaces")
def get_namespaces() -> dict:
    """The namespaces, the current one, and the values a namespace holds.

    Returns:
        dict: `enabled` false and nothing else to show when the project does
            not use namespaces.
    """
    config = namespaces_config()
    if not config.enabled:
        return {"enabled": False, "fields": [], "namespaces": [], "current_id": None}
    return _state()


@router.post("/api/namespaces")
def create_namespace(body: NamespaceBody) -> dict:
    """Create a namespace and make it the current one.

    Raises:
        HTTPException: 404 if namespaces are not enabled, 422 if the
            namespace is refused.
    """
    _require_enabled()
    try:
        namespace_store().create(body.name, body.values)
    except NamespaceError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return _state()


@router.put("/api/namespaces/{namespace_id}")
def update_namespace(namespace_id: str, body: NamespaceBody) -> dict:
    """Rename a namespace and replace its values.

    Raises:
        HTTPException: 404 if namespaces are not enabled or the id is
            unknown, 422 if the namespace is refused.
    """
    _require_enabled()
    try:
        namespace_store().update(namespace_id, body.name, body.values)
    except NamespaceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except NamespaceError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return _state()


@router.delete("/api/namespaces/{namespace_id}")
def delete_namespace(namespace_id: str) -> dict:
    """Delete a namespace.

    Raises:
        HTTPException: 404 if namespaces are not enabled or the id is unknown.
    """
    _require_enabled()
    try:
        namespace_store().delete(namespace_id)
    except NamespaceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return _state()


@router.post("/api/namespaces/{namespace_id}/select")
def select_namespace(namespace_id: str) -> dict:
    """Make a namespace the one runs are started in.

    Raises:
        HTTPException: 404 if namespaces are not enabled or the id is unknown.
    """
    _require_enabled()
    try:
        namespace_store().select(namespace_id)
    except NamespaceNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return _state()


@router.post("/api/namespaces/fields/{field_name}/options")
def list_namespace_field_options(field_name: str, body: FieldOptionsBody) -> dict:
    """The choices of a namespace value, as the test project lists them.

    Raises:
        HTTPException: 404 if namespaces are not enabled or the value is not
            a choice, 502 with the reason if the project cannot list them.
    """
    _require_enabled()
    field = next(
        (item for item in namespaces_config().fields if item.name == field_name),
        None,
    )
    if field is None or not field.options_module:
        raise HTTPException(
            status_code=404,
            detail=f"No namespace value named {field_name!r} has a list of choices",
        )
    try:
        options = list_field_options(field, body.values, module_runner())
    except FieldOptionsError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return {"options": [asdict(option) for option in options]}


def _require_enabled() -> None:
    if not namespaces_config().enabled:
        raise HTTPException(status_code=404, detail="Namespaces are not enabled")


def _state() -> dict:
    snapshot = namespace_store().snapshot()
    return {
        "enabled": True,
        "fields": [field.model_dump() for field in namespaces_config().fields],
        "namespaces": [
            {"id": item.id, "name": item.name, "values": dict(item.values)}
            for item in snapshot.namespaces
        ],
        "current_id": snapshot.current.id if snapshot.current else None,
    }
