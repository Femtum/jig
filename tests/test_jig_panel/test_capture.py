from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from jig.jig_panel import capture
from jig.pytest_jig.utils import photo_store
from jig.pytest_jig.utils.photo_store import new_capture_token, open_capture

JPEG = b"\xff\xd8\xff photo"


@pytest.fixture
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    monkeypatch.setattr(photo_store, "photo_directory", lambda: tmp_path)
    monkeypatch.setattr(capture, "reachable_host", lambda _host: "192.168.137.1")
    app = FastAPI()
    app.include_router(capture.router)
    return TestClient(app)


@pytest.fixture
def token(client: TestClient) -> str:  # noqa: ARG001 — photos go to its tmp dir
    token = new_capture_token()
    open_capture(token)
    return token


def test_the_dialog_learns_where_a_phone_opens_it(client: TestClient, token: str):
    url = client.get(f"/api/capture/{token}").json()["url"]

    assert url.startswith("http://192.168.137.1:")
    assert url.endswith(f"/capture/{token}")


def test_the_address_is_drawn_as_a_qr_code(client: TestClient, token: str):
    response = client.get(f"/api/capture/{token}/qr.svg")

    assert response.status_code == 200
    assert response.headers["content-type"] == "image/svg+xml"
    assert response.content.startswith(b"<svg")


def test_a_photo_sent_from_the_phone_is_listed_for_the_dialog(
    client: TestClient,
    token: str,
):
    sent = client.post(
        f"/api/capture/{token}/photos",
        content=JPEG,
        headers={"Content-Type": "image/jpeg"},
    ).json()

    photos = client.get(f"/api/capture/{token}/photos").json()["photos"]
    assert [photo["id"] for photo in photos] == [sent["id"]]


def test_the_phone_page_offers_the_camera(client: TestClient, token: str):
    page = client.get(f"/capture/{token}")

    assert page.status_code == 200
    assert 'capture="environment"' in page.text


def test_a_closed_dialog_accepts_nothing(client: TestClient, token: str):
    photo_store.close_capture(token)

    assert client.get(f"/capture/{token}").status_code == 404
    assert (
        client.post(
            f"/api/capture/{token}/photos",
            content=JPEG,
            headers={"Content-Type": "image/jpeg"},
        ).status_code
        == 404
    )


@pytest.mark.usefixtures("client")
def test_an_unknown_token_opens_nothing(client: TestClient):
    assert client.get("/capture/not-a-token-at-all-0000").status_code == 404
    assert client.get("/api/capture/..%2F..%2Fjig.toml").status_code == 404


def test_a_local_only_panel_shows_no_code(
    client: TestClient,
    token: str,
    monkeypatch: pytest.MonkeyPatch,
):
    monkeypatch.setattr(capture, "reachable_host", lambda _host: None)

    assert client.get(f"/api/capture/{token}").json() == {"url": None}
    assert client.get(f"/api/capture/{token}/qr.svg").status_code == 404
