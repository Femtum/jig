# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

from __future__ import annotations

from typing import TYPE_CHECKING

import pytest

from jig.jig_panel.stand_file import StandFileError, read_json, write_json

if TYPE_CHECKING:
    from pathlib import Path


def test_given_no_file_when_read_then_there_is_no_content(tmp_path: Path):
    path = tmp_path / "choices.json"

    content = read_json(path)

    assert content is None


def test_given_content_when_written_then_it_is_read_back_and_no_draft_is_left(
    tmp_path: Path,
):
    path = tmp_path / ".jig" / "choices.json"
    content = {"values": {"results": "local"}, "note": "été"}

    write_json(path, content)

    assert read_json(path) == {"values": {"results": "local"}, "note": "été"}
    assert path.read_text(encoding="utf-8") == (
        '{\n  "values": {\n    "results": "local"\n  },\n  "note": "été"\n}\n'
    )
    assert [entry.name for entry in (tmp_path / ".jig").iterdir()] == ["choices.json"]


def test_given_a_file_when_written_again_then_the_new_content_replaces_the_old(
    tmp_path: Path,
):
    path = tmp_path / "choices.json"
    content = {"values": {"results": "datastore"}}
    write_json(path, {"values": {"results": "local"}})

    write_json(path, content)

    assert read_json(path) == {"values": {"results": "datastore"}}


@pytest.mark.parametrize(
    "raw",
    [
        b"not json",
        b'{"values": ',
        b'{"note": "\xe9"}',
    ],
)
def test_given_a_file_that_is_not_utf8_json_when_read_then_it_is_refused_not_reset(
    tmp_path: Path,
    raw: bytes,
):
    path = tmp_path / "choices.json"
    path.write_bytes(raw)

    with pytest.raises(StandFileError, match=r"choices\.json: cannot be read"):
        read_json(path)

    assert path.read_bytes() == raw
