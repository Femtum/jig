from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from jig.jig_panel.photo_upload import router
from jig.pytest_jig.utils import photo_store


@pytest.fixture
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.setattr(photo_store, "photo_directory", lambda: tmp_path)
    app = FastAPI()
    app.include_router(router)
    return TestClient(app)


def test_an_uploaded_photo_is_stored_and_named_by_its_id(client: TestClient):
    response = client.post(
        "/api/upload_photo",
        content=b"\xff\xd8\xff photo",
        headers={"Content-Type": "image/jpeg"},
    )

    assert response.status_code == 200
    body = response.json()
    assert photo_store.find_photo(body["id"]).sha256 == body["sha256"]


def test_an_upload_that_is_not_a_photo_is_refused(client: TestClient):
    response = client.post(
        "/api/upload_photo",
        content=b"hello",
        headers={"Content-Type": "text/plain"},
    )

    assert response.status_code == 400
