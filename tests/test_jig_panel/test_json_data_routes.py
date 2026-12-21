# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import json
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from jig.jig_panel.json_data_routes import Statestore, configured_statestore, router


@pytest.fixture
def statestore(tmp_path: Path) -> Statestore:
    return Statestore(directory=tmp_path, live_doc_id="localhost_8019")


@pytest.fixture
def client(statestore: Statestore) -> TestClient:
    app = FastAPI()
    app.include_router(router)
    app.dependency_overrides[configured_statestore] = lambda: statestore
    return TestClient(app)


def test_given_stored_runs_when_polled_then_the_rows_come_with_their_tag(
    statestore: Statestore,
    client: TestClient,
):
    document = {"_id": "1797696916685", "name": "Pulse traces", "status": "passed"}
    (statestore.directory / "1797696916685.json").write_text(json.dumps(document))

    response = client.get("/api/json_data?scope=all")

    assert response.status_code == 200
    assert response.headers["ETag"].startswith('"')
    assert response.headers["Cache-Control"] == "no-store"
    assert response.json() == {
        "rows": [
            {
                "id": "1797696916685",
                "key": "1797696916685",
                "value": {"rev": "1-0", "summary": True},
                "doc": {
                    "_id": "1797696916685",
                    "name": "Pulse traces",
                    "status": "passed",
                },
            },
        ],
        "total_rows": 1,
    }


def test_given_the_tag_of_the_rows_held_when_nothing_changed_then_nothing_is_sent(
    statestore: Statestore,
    client: TestClient,
):
    document = {"_id": "1797696916685", "name": "Pulse traces", "status": "passed"}
    (statestore.directory / "1797696916685.json").write_text(json.dumps(document))
    held_tag = client.get("/api/json_data?scope=all").headers["ETag"]

    response = client.get(
        "/api/json_data?scope=all",
        headers={"If-None-Match": held_tag},
    )

    assert response.status_code == 304
    assert response.content == b""
    assert response.headers["ETag"] == held_tag


def test_given_a_weakened_tag_of_the_rows_held_when_nothing_changed_then_nothing_is_sent(
    statestore: Statestore,
    client: TestClient,
):
    document = {"_id": "1797696916685", "name": "Pulse traces", "status": "passed"}
    (statestore.directory / "1797696916685.json").write_text(json.dumps(document))
    held_tag = client.get("/api/json_data?scope=all").headers["ETag"]

    response = client.get(
        "/api/json_data?scope=all",
        headers={"If-None-Match": f"W/{held_tag}"},
    )

    assert response.status_code == 304
    assert response.content == b""


def test_given_the_tag_of_the_rows_held_when_a_run_is_stored_then_the_rows_are_sent(
    statestore: Statestore,
    client: TestClient,
):
    document = {"_id": "1797696916685", "name": "Pulse traces", "status": "passed"}
    (statestore.directory / "1797696916685.json").write_text(json.dumps(document))
    held_tag = client.get("/api/json_data?scope=all").headers["ETag"]
    stored = {"_id": "1797696932072", "name": "Pulse traces", "status": "failed"}
    (statestore.directory / "1797696932072.json").write_text(json.dumps(stored))

    response = client.get(
        "/api/json_data?scope=all",
        headers={"If-None-Match": held_tag},
    )

    assert response.status_code == 200
    assert [row["id"] for row in response.json()["rows"]] == [
        "1797696916685",
        "1797696932072",
    ]


def test_given_a_stored_run_when_opened_then_it_comes_whole(
    statestore: Statestore,
    client: TestClient,
):
    document = {
        "_id": "1797696916685",
        "name": "Pulse traces",
        "status": "passed",
        "modules": {"laser/test_pulses": {"cases": {"test_traces": {"chart": {}}}}},
    }
    (statestore.directory / "1797696916685.json").write_text(json.dumps(document))

    response = client.get("/api/json_data/1797696916685")

    assert response.status_code == 200
    assert response.json() == {
        "id": "1797696916685",
        "key": "1797696916685",
        "value": {"rev": "1-0"},
        "doc": {
            "_id": "1797696916685",
            "name": "Pulse traces",
            "status": "passed",
            "modules": {"laser/test_pulses": {"cases": {"test_traces": {"chart": {}}}}},
        },
    }


def test_given_a_stored_run_held_when_opened_again_then_nothing_is_sent(
    statestore: Statestore,
    client: TestClient,
):
    document = {"_id": "1797696916685", "name": "Pulse traces", "status": "passed"}
    (statestore.directory / "1797696916685.json").write_text(json.dumps(document))
    held_tag = client.get("/api/json_data/1797696916685").headers["ETag"]

    response = client.get(
        "/api/json_data/1797696916685",
        headers={"If-None-Match": held_tag},
    )

    assert response.status_code == 304
    assert response.content == b""


def test_given_no_run_under_the_id_when_opened_then_it_is_not_found(
    statestore: Statestore,
    client: TestClient,
):
    document = {"_id": "1797696916685", "name": "Pulse traces", "status": "passed"}
    (statestore.directory / "1797696916685.json").write_text(json.dumps(document))

    response = client.get("/api/json_data/1797696999999")

    assert response.status_code == 404
    assert response.json() == {"detail": "No document is stored under '1797696999999'"}


def test_given_couchdb_storage_when_a_run_is_opened_then_it_is_not_found():
    app = FastAPI()
    app.include_router(router)
    app.dependency_overrides[configured_statestore] = lambda: None
    client = TestClient(app)

    response = client.get("/api/json_data/1797696916685")

    assert response.status_code == 404
    assert response.json() == {"detail": "JSON storage not configured"}


def test_given_couchdb_storage_when_polled_then_it_says_so():
    app = FastAPI()
    app.include_router(router)
    app.dependency_overrides[configured_statestore] = lambda: None
    client = TestClient(app)

    response = client.get("/api/json_data?scope=all")

    assert response.status_code == 200
    assert response.json() == {"error": "JSON storage not configured"}
