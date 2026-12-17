import json
from pathlib import Path

import pytest

from jig.pytest_jig.db.json import common
from jig.pytest_jig.db.json.common import update_db


def test_given_a_free_state_file_when_written_then_it_holds_the_document(
    tmp_path: Path,
):
    """The usual write: nothing holds the file, so nothing is waited for."""
    file_path = tmp_path / "storage" / "stand.json"

    update_db(tmp_path / "storage", file_path, {"status": "run"})

    assert json.loads(file_path.read_text()) == {"status": "run"}
    assert not (tmp_path / "storage" / "stand.tmp").exists()


def test_given_a_state_file_held_open_twice_when_written_then_the_write_waits_for_it(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    """Windows refuses to replace a file the panel is reading: the write tries again."""
    file_path = tmp_path / "stand.json"
    file_path.write_text('{"status": "ready"}')
    refusals = [
        PermissionError(13, "Access is denied"),
        PermissionError(13, "Access is denied"),
    ]
    replace = Path.replace

    def replace_once_free(self: Path, target: Path) -> Path:
        if refusals:
            raise refusals.pop()
        return replace(self, target)

    waits: list[float] = []
    monkeypatch.setattr(Path, "replace", replace_once_free)
    monkeypatch.setattr(common.time, "sleep", waits.append)

    update_db(tmp_path, file_path, {"status": "run"})

    assert json.loads(file_path.read_text()) == {"status": "run"}
    assert waits == [0.02, 0.02]


def test_given_a_state_file_never_freed_when_written_then_the_refusal_is_raised_and_nothing_left(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    """A file that stays held is a real fault: it is reported, after 100 tries."""
    file_path = tmp_path / "stand.json"
    file_path.write_text('{"status": "ready"}')

    def never_free(self: Path, target: Path) -> Path:
        raise PermissionError(13, "Access is denied")

    waits: list[float] = []
    monkeypatch.setattr(Path, "replace", never_free)
    monkeypatch.setattr(common.time, "sleep", waits.append)

    with pytest.raises(PermissionError, match="Access is denied"):
        update_db(tmp_path, file_path, {"status": "run"})

    assert len(waits) == 99
    assert json.loads(file_path.read_text()) == {"status": "ready"}
    assert not (tmp_path / "stand.tmp").exists()
