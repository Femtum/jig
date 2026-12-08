import json
from pathlib import Path

import pytest

from jig import BooleanField, FormAnswerError, FormWidget, PhotoError, PhotoField
from jig.pytest_jig.utils import photo_store
from jig.pytest_jig.utils.photo_store import save_photo

JPEG = b"\xff\xd8\xff\xe0 not a real jpeg, but bytes are bytes"


@pytest.fixture
def photo_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    directory = tmp_path / "photos"
    monkeypatch.setattr(photo_store, "photo_directory", lambda: directory)
    return directory


def _form() -> FormWidget:
    return FormWidget(
        [
            BooleanField(name="nuts", label="Cage nuts at 31U"),
            PhotoField(name="photos", label="Each front rail", max_photos=2),
        ]
    )


@pytest.mark.usefixtures("photo_dir")
def test_given_a_form_with_ticks_and_photos_when_answered_then_both_come_back():
    """Ticks and photos of one step are answered in one dialog."""
    first = save_photo(JPEG, "image/jpeg")
    second = save_photo(JPEG + b"!", "image/jpeg")

    answer = _form().convert_data({"nuts": True, "photos": [first.id, second.id]})

    assert answer == {"nuts": True, "photos": [first, second]}


@pytest.mark.usefixtures("photo_dir")
def test_given_photos_sent_as_json_text_when_answered_then_they_are_resolved():
    photo = save_photo(JPEG, "image/jpeg")

    answer = _form().convert_data(json.dumps({"nuts": False, "photos": json.dumps([photo.id])}))

    assert answer["photos"] == [photo]


@pytest.mark.usefixtures("photo_dir")
def test_given_no_photo_when_none_is_required_then_the_answer_is_an_empty_list():
    assert _form().convert_data({"nuts": True})["photos"] == []


@pytest.mark.usefixtures("photo_dir")
def test_given_too_many_photos_when_answered_then_the_form_is_refused():
    ids = [save_photo(JPEG + bytes([index]), "image/jpeg").id for index in range(3)]

    with pytest.raises(FormAnswerError, match="expected 0 to 2 photos, got 3"):
        _form().convert_data({"nuts": True, "photos": ids})


@pytest.mark.usefixtures("photo_dir")
def test_given_an_unknown_photo_id_when_answered_then_it_is_refused():
    with pytest.raises(PhotoError):
        _form().convert_data({"nuts": True, "photos": ["not-a-photo"]})


def test_given_impossible_bounds_then_the_field_is_refused():
    with pytest.raises(ValueError, match="min_photos"):
        PhotoField(name="photos", label="Rails", min_photos=3, max_photos=2)


@pytest.mark.usefixtures("photo_dir")
def test_given_a_photo_field_then_the_panel_gets_its_bounds_and_its_own_capture_token():
    fields = _form().to_dict()["info"]["fields"]

    assert fields[1]["type"] == "photo"
    assert (fields[1]["min_photos"], fields[1]["max_photos"]) == (0, 2)
    assert photo_store.is_capture_open(fields[1]["capture_token"])
    assert "capture_token" not in fields[0]


@pytest.mark.usefixtures("photo_dir")
def test_given_a_form_answered_then_a_phone_can_no_longer_send_photos_to_it():
    form = _form()
    token = form.to_dict()["info"]["fields"][1]["capture_token"]

    form.convert_data({"nuts": True, "photos": []})

    assert not photo_store.is_capture_open(token)
