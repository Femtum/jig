import json
from pathlib import Path

import pytest

from jig import PhotoError, PhotoWidget
from jig.pytest_jig.utils import photo_store
from jig.pytest_jig.utils.photo_store import find_photo, save_photo

JPEG = b"\xff\xd8\xff\xe0 not a real jpeg, but bytes are bytes"


@pytest.fixture
def photo_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    directory = tmp_path / "photos"
    monkeypatch.setattr(photo_store, "photo_directory", lambda: directory)
    return directory


@pytest.mark.usefixtures("photo_dir")
def test_save_photo_keeps_the_file_and_its_hash():
    photo = save_photo(JPEG, "image/jpeg")

    assert Path(photo.path).read_bytes() == JPEG
    assert Path(photo.path).suffix == ".jpg"
    assert photo.bytes == len(JPEG)
    assert len(photo.sha256) == 64
    assert find_photo(photo.id) == photo


@pytest.mark.usefixtures("photo_dir")
def test_save_photo_ignores_content_type_parameters():
    assert save_photo(JPEG, "image/PNG; charset=binary").content_type == "image/png"


@pytest.mark.parametrize(
    ("data", "content_type"),
    [(JPEG, "text/plain"), (JPEG, ""), (b"", "image/jpeg")],
)
@pytest.mark.usefixtures("photo_dir")
def test_save_photo_refuses_what_is_not_a_photo(data: bytes, content_type: str):
    with pytest.raises(PhotoError):
        save_photo(data, content_type)


@pytest.mark.usefixtures("photo_dir")
def test_find_photo_refuses_ids_that_could_leave_the_directory():
    with pytest.raises(PhotoError):
        find_photo("../../etc/passwd")


@pytest.mark.usefixtures("photo_dir")
def test_find_photo_refuses_an_unknown_id():
    with pytest.raises(PhotoError):
        find_photo("0" * 32)


@pytest.mark.usefixtures("photo_dir")
def test_widget_tells_the_panel_it_is_a_photo_widget():
    assert PhotoWidget().to_dict()["type"] == "photo"


@pytest.mark.parametrize(("low", "high"), [(-1, 3), (2, 1), (0, 0)])
def test_widget_refuses_impossible_bounds(low: int, high: int):
    with pytest.raises(ValueError, match="min_photos"):
        PhotoWidget(min_photos=low, max_photos=high)


@pytest.mark.usefixtures("photo_dir")
def test_widget_resolves_the_answer_into_stored_photos():
    first = save_photo(JPEG, "image/jpeg")
    second = save_photo(JPEG + b"!", "image/jpeg")

    photos = PhotoWidget(max_photos=2).convert_data(json.dumps([first.id, second.id]))

    assert photos == [first, second]


@pytest.mark.usefixtures("photo_dir")
def test_widget_refuses_too_few_photos():
    with pytest.raises(PhotoError):
        PhotoWidget(min_photos=1).convert_data("[]")


@pytest.mark.usefixtures("photo_dir")
def test_widget_allows_no_photo_when_none_is_required():
    assert PhotoWidget(min_photos=0).convert_data("") == []


@pytest.mark.usefixtures("photo_dir")
def test_widget_refuses_an_answer_that_is_not_a_list():
    with pytest.raises(PhotoError):
        PhotoWidget().convert_data('{"id": 1}')


@pytest.mark.usefixtures("photo_dir")
def test_widget_accepts_photos_from_a_phone_until_it_is_answered():
    widget = PhotoWidget(min_photos=0)
    token = widget.to_dict()["info"]["capture_token"]
    assert photo_store.is_capture_open(token)

    widget.convert_data("[]")

    assert not photo_store.is_capture_open(token)


@pytest.mark.usefixtures("photo_dir")
def test_two_widgets_never_share_a_capture_token():
    first = PhotoWidget().to_dict()["info"]["capture_token"]
    second = PhotoWidget().to_dict()["info"]["capture_token"]

    assert first != second


@pytest.mark.usefixtures("photo_dir")
def test_a_capture_token_is_never_read_as_a_path():
    assert not photo_store.is_capture_open("../../etc/passwd")
    assert photo_store.capture_photos("../../etc/passwd") == []
    with pytest.raises(PhotoError):
        photo_store.open_capture("../../etc/passwd")


def test_widget_describes_its_bounds_and_its_capture_token_to_the_panel(
    photo_dir: Path,  # noqa: ARG001
):
    info = PhotoWidget(min_photos=2, max_photos=3).to_dict()["info"]

    assert info["min_photos"] == 2
    assert info["max_photos"] == 3
    assert len(info["capture_token"]) >= 16
