import json
from pathlib import Path

from jig.jig_panel.json_rows import RowScope, read_rows

DIALOG = {"dialog_text": "look", "image": {"base64": "A" * 1000}}


def _write(directory: Path, doc_id: str, dialog: dict) -> None:
    document = {
        "_id": doc_id,
        "_rev": "1-0",
        "modules": {"m": {"cases": {"c": {"name": "case", "dialog_box": dialog}}}},
    }
    (directory / f"{doc_id}.json").write_text(json.dumps(document))


def _dialog(rows: list[dict], doc_id: str) -> dict:
    row = next(row for row in rows if row["id"] == doc_id)
    return row["doc"]["modules"]["m"]["cases"]["c"]["dialog_box"]


def test_live_scope_reads_only_the_run_in_progress(tmp_path: Path):
    _write(tmp_path, "live", DIALOG)
    _write(tmp_path, "old", DIALOG)

    rows = read_rows(tmp_path, "live", RowScope.LIVE)

    assert [row["id"] for row in rows] == ["live"]


def test_finished_runs_lose_their_dialogs_but_the_live_run_keeps_them(tmp_path: Path):
    _write(tmp_path, "live", DIALOG)
    _write(tmp_path, "old", DIALOG)

    rows = read_rows(tmp_path, "live", RowScope.ALL)

    assert _dialog(rows, "live") == DIALOG
    assert _dialog(rows, "old") == {}


def test_a_finished_run_is_read_again_once_its_file_changes(tmp_path: Path):
    _write(tmp_path, "old", {})
    read_rows(tmp_path, "live")
    document = json.loads((tmp_path / "old.json").read_text())
    document["status"] = "passed"
    (tmp_path / "old.json").write_text(json.dumps(document) + " ")

    rows = read_rows(tmp_path, "live")

    assert rows[0]["doc"]["status"] == "passed"


def test_a_missing_folder_has_no_rows(tmp_path: Path):
    assert read_rows(tmp_path / "absent", "live") == []
