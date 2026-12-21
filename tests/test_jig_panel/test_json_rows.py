import json
from pathlib import Path

from jig.jig_panel.json_rows import (
    RowScope,
    read_row,
    read_rows,
    row_tag,
    rows_tag,
    run_summary,
)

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


def test_the_live_run_keeps_its_dialogs(tmp_path: Path):
    _write(tmp_path, "live", DIALOG)
    _write(tmp_path, "old", DIALOG)

    rows = read_rows(tmp_path, "live", RowScope.ALL)

    assert _dialog(rows, "live") == DIALOG


def test_an_opened_finished_run_comes_without_its_dialogs(tmp_path: Path):
    _write(tmp_path, "live", DIALOG)
    _write(tmp_path, "old", DIALOG)

    row = read_row(tmp_path, "old")

    assert _dialog([row], "old") == {}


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


def test_a_finished_run_is_listed_by_its_summary(tmp_path: Path):
    document = {
        "_id": "1797696916685",
        "name": "Pulse traces",
        "run_name": "Pulse traces / Pulse emission",
        "status": "passed",
        "start_time": 1797696900,
        "stop_time": 1797696916,
        "dut": {"serial_number": "FB-0042", "part_number": "LS-7"},
        "modules": {"laser/test_pulses": {"cases": {"test_traces": {"chart": {}}}}},
    }
    (tmp_path / "1797696916685.json").write_text(json.dumps(document))

    rows = read_rows(tmp_path, "localhost_8019", RowScope.ALL)

    assert rows == [
        {
            "id": "1797696916685",
            "key": "1797696916685",
            "value": {"rev": "1-0", "summary": True},
            "doc": {
                "_id": "1797696916685",
                "name": "Pulse traces",
                "run_name": "Pulse traces / Pulse emission",
                "status": "passed",
                "start_time": 1797696900,
                "stop_time": 1797696916,
                "dut": {"serial_number": "FB-0042"},
            },
        },
    ]


def test_the_live_run_is_listed_whole(tmp_path: Path):
    document = {
        "_id": "localhost_8019",
        "_rev": "localhost_8019",
        "name": "Pulse traces",
        "status": "run",
        "modules": {"laser/test_pulses": {"cases": {"test_traces": {"chart": {}}}}},
    }
    (tmp_path / "localhost_8019.json").write_text(json.dumps(document))

    rows = read_rows(tmp_path, "localhost_8019", RowScope.ALL)

    assert rows == [
        {
            "id": "localhost_8019",
            "key": "localhost_8019",
            "value": {"rev": "localhost_8019"},
            "doc": {
                "_id": "localhost_8019",
                "_rev": "localhost_8019",
                "name": "Pulse traces",
                "status": "run",
                "modules": {
                    "laser/test_pulses": {"cases": {"test_traces": {"chart": {}}}},
                },
            },
        },
    ]


def test_an_opened_finished_run_comes_whole(tmp_path: Path):
    document = {
        "_id": "1797696916685",
        "name": "Pulse traces",
        "status": "passed",
        "modules": {"laser/test_pulses": {"cases": {"test_traces": {"chart": {}}}}},
    }
    (tmp_path / "1797696916685.json").write_text(json.dumps(document))

    row = read_row(tmp_path, "1797696916685")

    assert row == {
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


def test_a_run_stored_under_no_such_id_is_not_found(tmp_path: Path):
    document = {"_id": "1797696916685", "name": "Pulse traces", "status": "passed"}
    (tmp_path / "1797696916685.json").write_text(json.dumps(document))

    row = read_row(tmp_path, "1797696999999")

    assert row is None


def test_an_id_that_is_a_path_is_not_followed(tmp_path: Path):
    storage_dir = tmp_path / "statestore"
    storage_dir.mkdir()
    document = {"_id": "secret", "name": "Outside", "status": "passed"}
    (tmp_path / "secret.json").write_text(json.dumps(document))

    row = read_row(storage_dir, "../secret")

    assert row is None


def test_the_tag_of_the_rows_stays_while_no_file_changes(tmp_path: Path):
    document = {"_id": "1797696916685", "name": "Pulse traces", "status": "passed"}
    (tmp_path / "1797696916685.json").write_text(json.dumps(document))
    first_tag = rows_tag(tmp_path, "localhost_8019", RowScope.ALL)

    second_tag = rows_tag(tmp_path, "localhost_8019", RowScope.ALL)

    assert second_tag == first_tag


def test_the_tag_of_the_rows_changes_when_a_run_is_stored(tmp_path: Path):
    document = {"_id": "1797696916685", "name": "Pulse traces", "status": "passed"}
    (tmp_path / "1797696916685.json").write_text(json.dumps(document))
    first_tag = rows_tag(tmp_path, "localhost_8019", RowScope.ALL)
    stored = {"_id": "1797696932072", "name": "Pulse traces", "status": "failed"}
    (tmp_path / "1797696932072.json").write_text(json.dumps(stored))

    second_tag = rows_tag(tmp_path, "localhost_8019", RowScope.ALL)

    assert second_tag != first_tag


def test_the_tag_of_the_live_run_changes_when_its_file_is_replaced(tmp_path: Path):
    document = {"_id": "localhost_8019", "status": "run", "progress": 10}
    (tmp_path / "localhost_8019.json").write_text(json.dumps(document))
    first_tag = rows_tag(tmp_path, "localhost_8019", RowScope.LIVE)
    replacement = {"_id": "localhost_8019", "status": "run", "progress": 20}
    (tmp_path / "localhost_8019.json.tmp").write_text(json.dumps(replacement))
    (tmp_path / "localhost_8019.json.tmp").replace(tmp_path / "localhost_8019.json")

    second_tag = rows_tag(tmp_path, "localhost_8019", RowScope.LIVE)

    assert second_tag != first_tag


def test_the_tag_of_the_live_run_ignores_a_finished_run_stored(tmp_path: Path):
    document = {"_id": "localhost_8019", "status": "run", "progress": 10}
    (tmp_path / "localhost_8019.json").write_text(json.dumps(document))
    first_tag = rows_tag(tmp_path, "localhost_8019", RowScope.LIVE)
    stored = {"_id": "1797696932072", "name": "Pulse traces", "status": "failed"}
    (tmp_path / "1797696932072.json").write_text(json.dumps(stored))

    second_tag = rows_tag(tmp_path, "localhost_8019", RowScope.LIVE)

    assert second_tag == first_tag


def test_the_tag_of_one_run_is_not_that_of_the_list(tmp_path: Path):
    document = {"_id": "1797696916685", "name": "Pulse traces", "status": "passed"}
    (tmp_path / "1797696916685.json").write_text(json.dumps(document))
    list_tag = rows_tag(tmp_path, "1797696916685", RowScope.LIVE)

    run_tag = row_tag(tmp_path, "1797696916685")

    assert run_tag != list_tag


def test_a_run_without_a_device_is_summarised_without_one():
    document = {
        "_id": "1797696916685",
        "name": "Pulse traces",
        "status": "stopped",
        "start_time": 1797696900,
        "dut": {},
        "modules": {},
    }

    summary = run_summary(document)

    assert summary == {
        "_id": "1797696916685",
        "name": "Pulse traces",
        "status": "stopped",
        "start_time": 1797696900,
    }
