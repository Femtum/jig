# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

from __future__ import annotations

import json
from typing import TYPE_CHECKING

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from jig.common.config import NamespaceFieldConfig, NamespacesConfig
from jig.jig_panel.namespaces import routes
from jig.jig_panel.namespaces.field_options import ModuleRun
from jig.jig_panel.namespaces.namespace_store import NamespaceStore

if TYPE_CHECKING:
    from pathlib import Path

HOST_FIELD = {
    "name": "host",
    "label": "Host",
    "section": "Connection",
    "required": True,
    "placeholder": "",
    "hint": "",
    "options_module": "",
    "options_depend_on": [],
}


@pytest.fixture
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    """A panel whose project declares one namespace value, `host`."""
    config = NamespacesConfig(
        enabled=True,
        fields=[NamespaceFieldConfig(name="host", label="Host", section="Connection")],
    )
    monkeypatch.setattr(routes, "namespaces_config", lambda: config)
    monkeypatch.setattr(
        routes,
        "namespace_store",
        lambda: NamespaceStore(tmp_path / "namespaces.json", config.fields),
    )
    app = FastAPI()
    app.include_router(routes.router)
    return TestClient(app)


def test_given_no_namespace_when_listed_then_the_fields_are_given_and_none_is_current(
    client: TestClient,
):
    response = client.get("/api/namespaces")

    assert response.status_code == 200
    assert response.json() == {
        "enabled": True,
        "fields": [HOST_FIELD],
        "namespaces": [],
        "current_id": None,
    }


def test_given_a_namespace_when_created_then_it_is_listed_and_current(
    client: TestClient,
):
    body = {"name": "Station-D", "values": {"host": "192.0.2.43"}}

    response = client.post("/api/namespaces", json=body)

    assert response.status_code == 200
    created_id = response.json()["current_id"]
    assert response.json() == {
        "enabled": True,
        "fields": [HOST_FIELD],
        "namespaces": [
            {
                "id": created_id,
                "name": "Station-D",
                "values": {"host": "192.0.2.43"},
            },
        ],
        "current_id": created_id,
    }
    assert routes.current_namespace_start_args() == {
        "namespace.id": created_id,
        "namespace.name": "Station-D",
        "namespace.host": "192.0.2.43",
    }


def test_given_a_namespace_without_its_required_value_when_created_then_refused(
    client: TestClient,
):
    body = {"name": "Station-D", "values": {}}

    response = client.post("/api/namespaces", json=body)

    assert response.status_code == 422
    assert response.json() == {"detail": "Host is required"}
    assert client.get("/api/namespaces").json()["namespaces"] == []


def test_given_a_namespace_when_updated_then_the_list_shows_the_change(
    client: TestClient,
):
    created_id = client.post(
        "/api/namespaces",
        json={"name": "Station-D", "values": {"host": "192.0.2.43"}},
    ).json()["current_id"]
    body = {"name": "Station-D2", "values": {"host": "192.0.2.99"}}

    response = client.put(f"/api/namespaces/{created_id}", json=body)

    assert response.status_code == 200
    assert response.json()["namespaces"] == [
        {"id": created_id, "name": "Station-D2", "values": {"host": "192.0.2.99"}},
    ]


def test_given_two_namespaces_when_the_first_is_selected_then_it_is_current(
    client: TestClient,
):
    first_id = client.post(
        "/api/namespaces",
        json={"name": "Station-D", "values": {"host": "192.0.2.43"}},
    ).json()["current_id"]
    second_id = client.post(
        "/api/namespaces",
        json={"name": "Station-E", "values": {"host": "192.0.2.44"}},
    ).json()["current_id"]

    response = client.post(f"/api/namespaces/{first_id}/select")

    assert response.status_code == 200
    assert response.json()["current_id"] == first_id
    assert [item["id"] for item in response.json()["namespaces"]] == [
        first_id,
        second_id,
    ]


def test_given_the_only_namespace_when_deleted_then_none_is_left_and_runs_get_nothing(
    client: TestClient,
):
    created_id = client.post(
        "/api/namespaces",
        json={"name": "Station-D", "values": {"host": "192.0.2.43"}},
    ).json()["current_id"]

    response = client.delete(f"/api/namespaces/{created_id}")

    assert response.status_code == 200
    assert response.json() == {
        "enabled": True,
        "fields": [HOST_FIELD],
        "namespaces": [],
        "current_id": None,
    }
    assert routes.current_namespace_start_args() == {}


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("put", "/api/namespaces/unknown"),
        ("delete", "/api/namespaces/unknown"),
        ("post", "/api/namespaces/unknown/select"),
    ],
)
def test_given_an_unknown_id_when_changed_then_it_is_not_found(
    client: TestClient,
    method: str,
    path: str,
):
    body = {"name": "Station-D", "values": {"host": "192.0.2.43"}}

    response = client.request(method, path, json=body)

    assert response.status_code == 404
    assert response.json() == {"detail": "No namespace is stored under unknown"}


def test_given_a_project_without_namespaces_when_listed_then_they_are_off(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
):
    monkeypatch.setattr(routes, "namespaces_config", NamespacesConfig)

    response = client.get("/api/namespaces")

    assert response.status_code == 200
    assert response.json() == {
        "enabled": False,
        "fields": [],
        "namespaces": [],
        "current_id": None,
    }
    assert routes.current_namespace_start_args() == {}


def test_given_a_project_without_namespaces_when_one_is_created_then_it_is_refused(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
):
    monkeypatch.setattr(routes, "namespaces_config", NamespacesConfig)
    body = {"name": "Station-D", "values": {"host": "192.0.2.43"}}

    response = client.post("/api/namespaces", json=body)

    assert response.status_code == 404
    assert response.json() == {"detail": "Namespaces are not enabled"}


@pytest.fixture
def choices_client(monkeypatch: pytest.MonkeyPatch) -> TestClient:
    """A panel whose project lists the choices of `tenant`, and fails for `broken`."""
    config = NamespacesConfig(
        enabled=True,
        fields=[
            NamespaceFieldConfig(name="host", label="Host"),
            NamespaceFieldConfig(
                name="tenant",
                label="Tenant",
                options_module="my_project.tenants",
                options_depend_on=["host"],
            ),
            NamespaceFieldConfig(
                name="broken",
                label="Broken",
                options_module="my_project.broken",
            ),
        ],
    )

    def run_module(module: str, request: str) -> ModuleRun:
        if module == "my_project.broken":
            return ModuleRun(exit_status=1, output="", errors="No station answers\n")
        host = json.loads(request)["values"]["host"]
        return ModuleRun(
            exit_status=0,
            output=json.dumps({"options": [{"value": "0f3c", "label": f"At {host}"}]}),
            errors="",
        )

    monkeypatch.setattr(routes, "namespaces_config", lambda: config)
    monkeypatch.setattr(routes, "module_runner", lambda: run_module)
    app = FastAPI()
    app.include_router(routes.router)
    return TestClient(app)


def test_given_a_value_with_choices_when_they_are_asked_then_the_project_lists_them(
    choices_client: TestClient,
):
    body = {"values": {"host": "192.0.2.43"}}

    response = choices_client.post("/api/namespaces/fields/tenant/options", json=body)

    assert response.status_code == 200
    assert response.json() == {
        "options": [{"value": "0f3c", "label": "At 192.0.2.43"}],
    }


def test_given_a_project_that_cannot_list_them_when_asked_then_its_reason_is_given(
    choices_client: TestClient,
):
    body = {"values": {"host": "192.0.2.43"}}

    response = choices_client.post("/api/namespaces/fields/broken/options", json=body)

    assert response.status_code == 502
    assert response.json() == {"detail": "No station answers"}


@pytest.mark.parametrize("field_name", ["host", "unknown"])
def test_given_a_value_without_choices_when_they_are_asked_then_not_found(
    choices_client: TestClient,
    field_name: str,
):
    body = {"values": {"host": "192.0.2.43"}}

    response = choices_client.post(
        f"/api/namespaces/fields/{field_name}/options",
        json=body,
    )

    assert response.status_code == 404
    assert response.json() == {
        "detail": f"No namespace value named {field_name!r} has a list of choices",
    }
