# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from typing import TYPE_CHECKING

import pytest

from jig.jig_panel.run_export.run_times import duration_seconds, stand_time
from jig.jig_panel.run_export.stored_run import (
    RunNotFoundError,
    RunUnreadableError,
    find_stored_run,
)

if TYPE_CHECKING:
    from pathlib import Path


def test_given_a_finished_run_when_found_then_it_is_read_and_kept_as_stored(
    tmp_path: Path,
):
    document = {
        "_id": "1796156919811",
        "name": "Bench",
        "status": "failed",
        "start_time": 1796156628,
        "stop_time": 1796156918,
        "user": "Sammy",
        "test_stand": {"timezone": "America/Toronto"},
        "dut": {"serial_number": "FB-0042"},
        "process": {},
        "modules": {},
    }
    (tmp_path / "1796156919811.json").write_text(json.dumps(document))

    run = find_stored_run("1796156919811", tmp_path)

    assert run.document == document
    assert run.report.id == "1796156919811"
    assert run.report.name == "Bench"
    assert run.report.status.value == "failed"
    assert run.report.user == "Sammy"
    assert run.report.dut.serial_number == "FB-0042"


@pytest.mark.parametrize(
    "run_id",
    ["localhost_8000", "../jig", "1796156919811.json", ""],
)
def test_given_an_id_that_is_not_a_finished_run_when_found_then_it_is_not_found(
    tmp_path: Path,
    run_id: str,
):
    (tmp_path / "localhost_8000.json").write_text("{}")

    with pytest.raises(RunNotFoundError, match="is not the id of a finished run"):
        find_stored_run(run_id, tmp_path)


def test_given_no_run_under_the_id_when_found_then_it_is_not_found(tmp_path: Path):
    with pytest.raises(RunNotFoundError, match="No run is stored under 1796156919811"):
        find_stored_run("1796156919811", tmp_path)


@pytest.mark.parametrize(
    ("stored", "message"),
    [
        ("{not json", "Run 1796156919811 cannot be read"),
        ("[]", "Run 1796156919811 is stored as list, not an object"),
        ('{"_id": "1796156919811"}', "Run 1796156919811 is not a valid run report"),
    ],
)
def test_given_a_file_that_is_not_a_run_report_when_found_then_it_is_unreadable(
    tmp_path: Path,
    stored: str,
    message: str,
):
    (tmp_path / "1796156919811.json").write_text(stored)

    with pytest.raises(RunUnreadableError, match=message):
        find_stored_run("1796156919811", tmp_path)


def test_given_a_file_that_is_not_utf8_when_found_then_it_is_unreadable(
    tmp_path: Path,
):
    (tmp_path / "1796156919811.json").write_bytes(b'{"name": "Banc \xe9"}')

    with pytest.raises(RunUnreadableError, match="Run 1796156919811 cannot be read"):
        find_stored_run("1796156919811", tmp_path)


def test_given_a_stand_time_zone_when_a_time_is_read_then_it_is_on_the_stand_clock():
    moment = stand_time(1796156628, "America/Toronto")

    assert moment is not None
    assert moment.isoformat() == "2026-12-01T15:23:48-05:00"


@pytest.mark.parametrize("timezone_name", [None, "", "Not/AZone"])
def test_given_no_usable_time_zone_when_a_time_is_read_then_it_is_in_utc(
    timezone_name: str | None,
):
    moment = stand_time(1796156628, timezone_name)

    assert moment == datetime(2026, 12, 1, 20, 23, 48, tzinfo=timezone.utc)
    assert moment.utcoffset() == timedelta(0)


def test_given_no_time_when_read_then_there_is_none():
    assert stand_time(None, "America/Toronto") is None


@pytest.mark.parametrize(
    ("start_time", "stop_time", "expected"),
    [
        (1796156628, 1796156742, 114),
        (1796156628, None, None),
        (None, 1796156742, None),
    ],
)
def test_given_start_and_stop_when_the_duration_is_taken_then_it_needs_both(
    start_time: int | None,
    stop_time: int | None,
    expected: int | None,
):
    assert duration_seconds(start_time, stop_time) == expected
