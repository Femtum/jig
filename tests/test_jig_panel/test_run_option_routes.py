# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

from __future__ import annotations

from typing import TYPE_CHECKING

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from jig.common.config import RunOptionChoiceConfig, RunOptionConfig
from jig.jig_panel.run_options import routes
from jig.jig_panel.run_options.run_option_store import RunOptionStore

if TYPE_CHECKING:
    from pathlib import Path


@pytest.fixture
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    """A panel whose project declares one run option, `results`."""
    options = [
        RunOptionConfig(
            name="results",
            label="Results",
            choices=[
                RunOptionChoiceConfig(
                    value="datastore",
                    label="Datastore",
                    description="Kept by the station",
                ),
                RunOptionChoiceConfig(value="local", label="Local"),
            ],
            default="datastore",
        ),
    ]
    monkeypatch.setattr(routes, "run_options_config", lambda: options)
    monkeypatch.setattr(
        routes,
        "run_option_store",
        lambda: RunOptionStore(tmp_path / "run_options.json", options),
    )
    app = FastAPI()
    app.include_router(routes.router)
    return TestClient(app)


def test_given_nothing_chosen_when_listed_then_the_option_has_its_default(
    client: TestClient,
):
    response = client.get("/api/run-options")

    assert response.status_code == 200
    assert response.json() == {
        "options": [
            {
                "name": "results",
                "label": "Results",
                "choices": [
                    {
                        "value": "datastore",
                        "label": "Datastore",
                        "description": "Kept by the station",
                    },
                    {"value": "local", "label": "Local", "description": ""},
                ],
                "default": "datastore",
                "value": "datastore",
            },
        ],
    }


def test_given_a_choice_when_chosen_then_it_is_listed_and_handed_to_runs(
    client: TestClient,
):
    body = {"value": "local"}

    response = client.put("/api/run-options/results", json=body)

    assert response.status_code == 200
    assert response.json() == {
        "options": [
            {
                "name": "results",
                "label": "Results",
                "choices": [
                    {
                        "value": "datastore",
                        "label": "Datastore",
                        "description": "Kept by the station",
                    },
                    {"value": "local", "label": "Local", "description": ""},
                ],
                "default": "datastore",
                "value": "local",
            },
        ],
    }
    assert client.get("/api/run-options").json() == response.json()
    assert routes.current_run_option_start_args() == {"option.results": "local"}


def test_given_a_value_that_is_not_a_choice_when_chosen_then_refused(
    client: TestClient,
):
    body = {"value": "cloud"}

    response = client.put("/api/run-options/results", json=body)

    assert response.status_code == 422
    assert response.json() == {
        "detail": "'cloud' is not a choice of Results: datastore, local",
    }
    assert routes.current_run_option_start_args() == {"option.results": "datastore"}


def test_given_an_option_the_project_does_not_declare_when_chosen_then_not_found(
    client: TestClient,
):
    body = {"value": "fast"}

    response = client.put("/api/run-options/speed", json=body)

    assert response.status_code == 404
    assert response.json() == {"detail": "No run option is named 'speed'"}
    assert routes.current_run_option_start_args() == {"option.results": "datastore"}
