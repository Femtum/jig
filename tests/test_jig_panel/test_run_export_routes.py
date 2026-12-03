# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import io
import json
import zipfile
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from jig.jig_panel.run_export.routes import router
from jig.pytest_jig.utils import photo_store


@pytest.fixture
def storage(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """An empty JSON storage folder, with `runstore/` and `photos/` in it."""
    (tmp_path / "runstore").mkdir()
    (tmp_path / "photos").mkdir()
    monkeypatch.setattr(photo_store, "photo_directory", lambda: tmp_path / "photos")
    return tmp_path


@pytest.fixture
def client() -> TestClient:
    app = FastAPI()
    app.include_router(router)
    return TestClient(app)


def test_given_a_finished_run_when_its_archive_is_asked_then_a_zip_is_downloaded(
    storage: Path,
    client: TestClient,
):
    document = {
        "_id": "1796156919811",
        "name": "Bench",
        "status": "passed",
        "start_time": 1796156628,
        "stop_time": 1796156918,
        "test_stand": {"timezone": "America/Toronto"},
        "dut": {},
        "process": {},
        "modules": {
            "installation/test_reception": {
                "name": "Reception",
                "status": "passed",
                "group": "main",
                "start_time": 1796156628,
                "stop_time": 1796156743,
                "cases": {
                    "test_crates": {
                        "name": "Crates",
                        "status": "passed",
                        "group": "main",
                        "start_time": 1796156742,
                        "stop_time": 1796156743,
                        "photos": [{"id": "8ab47199b69041f0849e49e19a3f8823"}],
                    },
                },
            },
        },
    }
    (storage / "runstore" / "1796156919811.json").write_text(json.dumps(document))
    photo = storage / "photos" / "8ab47199b69041f0849e49e19a3f8823.jpg"
    photo.write_bytes(b"\xff\xd8\xff crate")
    (storage / "photos" / "8ab47199b69041f0849e49e19a3f8823.json").write_text(
        json.dumps(
            {
                "id": "8ab47199b69041f0849e49e19a3f8823",
                "path": str(photo),
                "sha256": "0" * 64,
                "bytes": 9,
                "content_type": "image/jpeg",
                "received_at": "2026-12-01T20:25:30+00:00",
            },
        ),
    )

    response = client.get("/api/runs/1796156919811/export.zip")

    assert response.status_code == 200
    assert response.headers["content-type"] == "application/zip"
    assert (
        response.headers["content-disposition"]
        == 'attachment; filename="Bench_20261201-152348.zip"'
    )
    with zipfile.ZipFile(io.BytesIO(response.content)) as archive:
        assert archive.namelist() == [
            "Bench_20261201-152348/report.pdf",
            "Bench_20261201-152348/run.json",
            "Bench_20261201-152348/summary.csv",
            "Bench_20261201-152348/measurements.csv",
            "Bench_20261201-152348/01_Reception/01_Crates/case.json",
            "Bench_20261201-152348/01_Reception/01_Crates/photos/"
            "01_8ab47199b69041f0849e49e19a3f8823.jpg",
        ]
        assert archive.read("Bench_20261201-152348/report.pdf").startswith(b"%PDF-")


def test_given_no_such_run_when_its_archive_is_asked_then_it_is_not_found(
    storage: Path,  # noqa: ARG001
    client: TestClient,
):
    response = client.get("/api/runs/1796156919811/export.zip")

    assert response.status_code == 404
    assert response.json() == {"detail": "No run is stored under 1796156919811"}


def test_given_the_run_in_progress_when_its_archive_is_asked_then_it_is_not_found(
    storage: Path,
    client: TestClient,
):
    (storage / "runstore" / "localhost_8000.json").write_text("{}")

    response = client.get("/api/runs/localhost_8000/export.zip")

    assert response.status_code == 404
    assert response.json() == {
        "detail": "'localhost_8000' is not the id of a finished run",
    }


def test_given_a_stored_file_that_is_not_a_report_when_asked_then_it_is_refused(
    storage: Path,
    client: TestClient,
):
    (storage / "runstore" / "1796156919811.json").write_text("[]")

    response = client.get("/api/runs/1796156919811/export.zip")

    assert response.status_code == 422
    assert response.json() == {
        "detail": "Run 1796156919811 is stored as list, not an object",
    }


def test_given_a_finished_run_when_its_report_is_asked_then_a_pdf_is_downloaded(
    storage: Path,
    client: TestClient,
):
    document = {
        "_id": "1796156919811",
        "name": "Bench",
        "status": "passed",
        "start_time": 1796156628,
        "stop_time": 1796156918,
        "test_stand": {"timezone": "America/Toronto"},
        "dut": {},
        "process": {},
        "modules": {},
    }
    (storage / "runstore" / "1796156919811.json").write_text(json.dumps(document))

    response = client.get("/api/runs/1796156919811/report.pdf")

    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    assert (
        response.headers["content-disposition"]
        == 'attachment; filename="Bench_20261201-152348.pdf"'
    )
    assert response.content.startswith(b"%PDF-")


def test_given_no_such_run_when_its_report_is_asked_then_it_is_not_found(
    storage: Path,  # noqa: ARG001
    client: TestClient,
):
    response = client.get("/api/runs/1796156919811/report.pdf")

    assert response.status_code == 404
    assert response.json() == {"detail": "No run is stored under 1796156919811"}


def test_given_a_stored_file_that_is_not_a_report_when_its_pdf_is_asked_then_refused(
    storage: Path,
    client: TestClient,
):
    (storage / "runstore" / "1796156919811.json").write_text("[]")

    response = client.get("/api/runs/1796156919811/report.pdf")

    assert response.status_code == 422
    assert response.json() == {
        "detail": "Run 1796156919811 is stored as list, not an object",
    }
