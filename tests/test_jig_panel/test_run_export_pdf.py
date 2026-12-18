# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

from __future__ import annotations

import io
from datetime import datetime, timezone
from typing import TYPE_CHECKING

import pytest
from PIL import Image
from pypdf import PdfReader

from jig.jig_panel.run_export.pdf_report import (
    BOLD_FONT,
    FONT_DIRECTORY,
    REGULAR_FONT,
    build_run_pdf,
    duration_text,
    limit_text,
    value_text,
)
from jig.pytest_jig.db.schema.v1 import (
    NumericMeasurement,
    ResultRunStore,
    StringMeasurement,
)

if TYPE_CHECKING:
    from pathlib import Path


def test_given_a_run_when_reported_then_the_pdf_prints_its_identity_and_every_case():
    document = {
        "_id": "1796156919811",
        "_rev": "1",
        "name": "Bench",
        "status": "failed",
        "start_time": 1796156628,
        "stop_time": 1796156918,
        "user": "Sammy",
        "test_stand": {"timezone": "America/Toronto", "location": "Quebec"},
        "dut": {"serial_number": "FB-0042", "info": {"customer": "Polaris"}},
        "process": {},
        "modules": {
            "laser/test_power": {
                "name": "Laser power",
                "status": "failed",
                "group": "main",
                "start_time": 1796156628,
                "stop_time": 1796156743,
                "cases": {
                    "test_warm_up": {
                        "name": "Warm up",
                        "status": "passed",
                        "group": "setup",
                        "start_time": 1796156628,
                        "stop_time": 1796156742,
                    },
                    "test_power": {
                        "name": "Power at 50 %",
                        "status": "failed",
                        "group": "main",
                        "start_time": 1796156742,
                        "stop_time": 1796156743,
                        "assertion_msg": "AssertionError: 4.2 W, expected 5 ± 0.5",
                        "msg": {"a": "Shutter open for 10 s"},
                        "measurements": [
                            {
                                "type": "numeric",
                                "name": "Average power",
                                "value": 4.2,
                                "unit": "W",
                                "operation": "gele",
                                "lower_limit": 4.5,
                                "upper_limit": 5.5,
                                "result": False,
                            },
                        ],
                        "artifact": {"setpoints": [50]},
                    },
                },
            },
        },
    }
    report = ResultRunStore.model_validate(document)
    generated_at = datetime(2026, 12, 3, 16, 40, tzinfo=timezone.utc)

    pdf = build_run_pdf(report, lambda _photo_id: None, generated_at)

    pages = PdfReader(io.BytesIO(pdf)).pages
    assert len(pages) == 1
    assert pages[0].extract_text().splitlines() == [
        "FAILEDBench",
        "Started 2026-12-01 15:23:48 EST",
        "Finished 2026-12-01 15:28:38 EST",
        "Duration 4 min 50 s",
        "Operator Sammy",
        "Run id 1796156919811",
        "Device under test",
        "Serial number FB-0042",
        "customer Polaris",
        "Test stand",
        "Location Quebec",
        "Summary",
        "2 cases: 1 passed, 1 failed",
        "# Module Case Status Duration",
        "1.1 Laser power Warm up passed 1 min 54 s",
        "1.2 Laser power Power at 50 % failed 1 s",
        "1. Laser power 1 min 55 s failed",
        "1.1  Warm up 1 min 54 s passed",
        "1.2  Power at 50 % 1 s failed",
        "AssertionError: 4.2 W, expected 5 ± 0.5",
        "Shutter open for 10 s",
        "Measurement Value Unit Limit Result",
        "Average power 4.2 W 4.5 ≤ x ≤ 5.5 failed",
        "Attached data: artifact.json of this case, in the data archive.",
        "Run 1796156919811 · report generated 2026-12-03 16:40:00 UTC Page 1 / 1",
    ]


def test_given_a_chart_when_reported_then_its_title_axes_and_legend_are_printed():
    document = {
        "_id": "1796156919811",
        "_rev": "1",
        "name": "Bench",
        "status": "passed",
        "start_time": 1796156628,
        "stop_time": 1796156918,
        "test_stand": {"timezone": "America/Toronto"},
        "dut": {},
        "process": {},
        "modules": {
            "laser/test_power": {
                "name": "Laser power",
                "status": "passed",
                "group": "main",
                "start_time": 1796156628,
                "stop_time": 1796156743,
                "cases": {
                    "test_sweep": {
                        "name": "Sweep",
                        "status": "passed",
                        "group": "main",
                        "start_time": 1796156742,
                        "stop_time": 1796156743,
                        "chart": {
                            "type": "line",
                            "title": "Power over time",
                            "x_label": "Time (s)",
                            "y_label": "Power (W)",
                            "marker_name": ["Measured", "Limit"],
                            "x_data": [[0, 5, None, 10], [0, 10]],
                            "y_data": [[4.1, 4.2, None, 4.3], [4.5, 4.5]],
                            "series_style": [
                                None,
                                {"mode": "lines", "color": "#c0392b"},
                            ],
                        },
                    },
                },
            },
        },
    }
    report = ResultRunStore.model_validate(document)
    generated_at = datetime(2026, 12, 3, 16, 40, tzinfo=timezone.utc)

    pdf = build_run_pdf(report, lambda _photo_id: None, generated_at)

    lines = PdfReader(io.BytesIO(pdf)).pages[0].extract_text().splitlines()
    assert lines[lines.index("1.1  Sweep 1 s passed") + 1 :] == [
        "Power over time",
        "0 5 10",
        "4.1",
        "4.2",
        "4.3",
        "4.4",
        "4.5",
        "Time (s)",
        "Power (W)",
        "Measured Limit",
        "Run 1796156919811 · report generated 2026-12-03 16:40:00 UTC Page 1 / 1",
    ]


def test_given_a_long_failure_when_reported_then_it_is_cut_and_the_archive_named():
    document = {
        "_id": "1796156919811",
        "_rev": "1",
        "name": "Bench",
        "status": "failed",
        "start_time": 1796156628,
        "stop_time": 1796156918,
        "test_stand": {"timezone": "America/Toronto"},
        "dut": {},
        "process": {},
        "modules": {
            "laser/test_power": {
                "name": "Laser power",
                "status": "failed",
                "group": "main",
                "start_time": 1796156628,
                "stop_time": 1796156743,
                "cases": {
                    "test_power": {
                        "name": "Power",
                        "status": "failed",
                        "group": "main",
                        "start_time": 1796156742,
                        "stop_time": 1796156743,
                        "assertion_msg": "Beginning " + "word " * 400 + "Ending",
                    },
                },
            },
        },
    }
    report = ResultRunStore.model_validate(document)
    generated_at = datetime(2026, 12, 3, 16, 40, tzinfo=timezone.utc)

    pdf = build_run_pdf(report, lambda _photo_id: None, generated_at)

    text = PdfReader(io.BytesIO(pdf)).pages[0].extract_text()
    assert "Beginning word word" in text
    assert "… (in full in the data archive)" in text
    assert "Ending" not in text


def test_given_a_measurement_hidden_from_the_panel_when_reported_then_it_is_printed():
    document = {
        "_id": "1796156919811",
        "_rev": "1",
        "name": "Bench",
        "status": "passed",
        "start_time": 1796156628,
        "stop_time": 1796156918,
        "test_stand": {"timezone": "America/Toronto"},
        "dut": {},
        "process": {},
        "modules": {
            "laser/test_pulses": {
                "name": "Pulse emission",
                "status": "passed",
                "group": "main",
                "start_time": 1796156628,
                "stop_time": 1796156743,
                "cases": {
                    "test_rate": {
                        "name": "Rate",
                        "status": "passed",
                        "group": "main",
                        "start_time": 1796156742,
                        "stop_time": 1796156743,
                        "measurements": [
                            {
                                "type": "numeric",
                                "name": "Pulse rate",
                                "value": 99.8,
                                "unit": "kHz",
                                "operation": "gele",
                                "lower_limit": 99,
                                "upper_limit": 101,
                                "result": True,
                                "is_shown_in_panel": False,
                            },
                        ],
                    },
                },
            },
        },
    }
    report = ResultRunStore.model_validate(document)
    generated_at = datetime(2026, 12, 3, 16, 40, tzinfo=timezone.utc)

    pdf = build_run_pdf(report, lambda _photo_id: None, generated_at)

    lines = PdfReader(io.BytesIO(pdf)).pages[0].extract_text().splitlines()
    assert "Pulse rate 99.8 kHz 99 ≤ x ≤ 101 passed" in lines


def test_given_a_phone_photo_stored_sideways_when_reported_then_it_is_printed_upright(
    tmp_path: Path,
):
    document = {
        "_id": "1796156919811",
        "_rev": "1",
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
                        "photos": [
                            {
                                "id": "8ab47199b69041f0849e49e19a3f8823",
                                "sha256": "49bf7ecb758e8356e255e3100cb1fdb4",
                                "received_at": "2026-12-01T20:25:30+00:00",
                            },
                        ],
                    },
                },
            },
        },
    }
    report = ResultRunStore.model_validate(document)
    generated_at = datetime(2026, 12, 3, 16, 40, tzinfo=timezone.utc)
    stored_photo = tmp_path / "8ab47199b69041f0849e49e19a3f8823.jpg"
    turn_a_quarter = Image.Exif()
    turn_a_quarter[0x0112] = 6
    Image.new("RGB", (40, 30), (200, 30, 30)).save(stored_photo, exif=turn_a_quarter)
    photo_files = {"8ab47199b69041f0849e49e19a3f8823": stored_photo}

    pdf = build_run_pdf(report, photo_files.get, generated_at)

    page = PdfReader(io.BytesIO(pdf)).pages[0]
    assert [image.image.size for image in page.images] == [(30, 40)]
    assert "sha256 49bf7ecb758e…  2026-12-01 15:25 EST" in page.extract_text()


def test_given_photos_that_cannot_be_printed_when_reported_then_each_says_why(
    tmp_path: Path,
):
    document = {
        "_id": "1796156919811",
        "_rev": "1",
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
                        "photos": [
                            {"id": "8ab47199b69041f0849e49e19a3f8823"},
                            {"id": "7a0906e716794a6da8927f1c241b645f"},
                        ],
                    },
                },
            },
        },
    }
    report = ResultRunStore.model_validate(document)
    generated_at = datetime(2026, 12, 3, 16, 40, tzinfo=timezone.utc)
    stored_photo = tmp_path / "8ab47199b69041f0849e49e19a3f8823.heic"
    stored_photo.write_bytes(b"not a format the report can read")
    photo_files = {"8ab47199b69041f0849e49e19a3f8823": stored_photo}

    pdf = build_run_pdf(report, photo_files.get, generated_at)

    page = PdfReader(io.BytesIO(pdf)).pages[0]
    assert list(page.images) == []
    assert ".heic photo cannot be printed" in page.extract_text()
    assert "Photo no longer stored" in page.extract_text()


def test_given_a_photo_too_large_for_pillow_when_reported_then_it_says_so(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
):
    document = {
        "_id": "1796156919811",
        "_rev": "1",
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
    report = ResultRunStore.model_validate(document)
    generated_at = datetime(2026, 12, 3, 16, 40, tzinfo=timezone.utc)
    stored_photo = tmp_path / "8ab47199b69041f0849e49e19a3f8823.jpg"
    Image.new("RGB", (40, 30), (200, 30, 30)).save(stored_photo)
    photo_files = {"8ab47199b69041f0849e49e19a3f8823": stored_photo}
    # Pillow refuses a picture of more than twice this many pixels.
    monkeypatch.setattr(Image, "MAX_IMAGE_PIXELS", 100)

    pdf = build_run_pdf(report, photo_files.get, generated_at)

    page = PdfReader(io.BytesIO(pdf)).pages[0]
    assert list(page.images) == []
    assert ".jpg photo cannot be printed" in page.extract_text()


def test_given_a_chart_with_values_that_are_not_numbers_when_reported_then_drawn():
    document = {
        "_id": "1796156919811",
        "_rev": "1",
        "name": "Bench",
        "status": "passed",
        "start_time": 1796156628,
        "stop_time": 1796156918,
        "test_stand": {"timezone": "America/Toronto"},
        "dut": {},
        "process": {},
        "modules": {
            "laser/test_power": {
                "name": "Laser power",
                "status": "passed",
                "group": "main",
                "start_time": 1796156628,
                "stop_time": 1796156743,
                "cases": {
                    "test_sweep": {
                        "name": "Sweep",
                        "status": "passed",
                        "group": "main",
                        "start_time": 1796156742,
                        "stop_time": 1796156743,
                        "chart": {
                            "type": "line",
                            "title": "Power over time",
                            "marker_name": ["Measured"],
                            "x_data": [[0, 5, 10, 15]],
                            "y_data": [[4.1, float("nan"), float("inf"), 4.3]],
                            "series_style": [
                                {
                                    "mode": "markers",
                                    "marker_symbol": "star",
                                    "color_values": [1.0, float("nan"), 2.0, 3.0],
                                },
                            ],
                        },
                    },
                },
            },
        },
    }
    report = ResultRunStore.model_validate(document)
    generated_at = datetime(2026, 12, 3, 16, 40, tzinfo=timezone.utc)

    pdf = build_run_pdf(report, lambda _photo_id: None, generated_at)

    lines = PdfReader(io.BytesIO(pdf)).pages[0].extract_text().splitlines()
    assert "Power over time" in lines
    assert "4.1" in lines
    assert "4.3" in lines


def test_given_more_series_than_the_legend_holds_when_reported_then_rest_is_counted():
    document = {
        "_id": "1796156919811",
        "_rev": "1",
        "name": "Bench",
        "status": "passed",
        "start_time": 1796156628,
        "stop_time": 1796156918,
        "test_stand": {"timezone": "America/Toronto"},
        "dut": {},
        "process": {},
        "modules": {
            "laser/test_power": {
                "name": "Laser power",
                "status": "passed",
                "group": "main",
                "start_time": 1796156628,
                "stop_time": 1796156743,
                "cases": {
                    "test_sweep": {
                        "name": "Sweep",
                        "status": "passed",
                        "group": "main",
                        "start_time": 1796156742,
                        "stop_time": 1796156743,
                        "chart": {
                            "type": "line",
                            "title": "Power per channel",
                            "marker_name": [
                                "Channel 1 " + "measured after the warm-up " * 9,
                                "Channel 2 " + "measured after the warm-up " * 9,
                                "Channel 3 " + "measured after the warm-up " * 9,
                                "Channel 4 " + "measured after the warm-up " * 9,
                                "Channel 5 " + "measured after the warm-up " * 9,
                                "Channel 6 " + "measured after the warm-up " * 9,
                                "Channel 7 " + "measured after the warm-up " * 9,
                                "Channel 8 " + "measured after the warm-up " * 9,
                                "Channel 9 " + "measured after the warm-up " * 9,
                            ],
                            "x_data": [[0, 10]] * 9,
                            "y_data": [
                                [1, 2],
                                [2, 3],
                                [3, 4],
                                [4, 5],
                                [5, 6],
                                [6, 7],
                                [7, 8],
                                [8, 9],
                                [9, 10],
                            ],
                        },
                    },
                },
            },
        },
    }
    report = ResultRunStore.model_validate(document)
    generated_at = datetime(2026, 12, 3, 16, 40, tzinfo=timezone.utc)

    pdf = build_run_pdf(report, lambda _photo_id: None, generated_at)

    lines = PdfReader(io.BytesIO(pdf)).pages[0].extract_text().splitlines()
    legend = [line for line in lines if line.startswith(("Channel", "and "))]
    assert [line[:9] for line in legend] == [
        "Channel 1",
        "Channel 2",
        "Channel 3",
        "Channel 4",
        "Channel 5",
        "and 4 mor",
    ]
    assert legend[0].endswith("\u2026")
    assert legend[5] == "and 4 more series"
    assert lines.index("Power per channel") < lines.index(legend[0])


def test_given_a_run_name_over_two_lines_when_reported_then_the_page_header_has_one():
    document = {
        "_id": "1796156919811",
        "_rev": "1",
        "name": "Bench\nof the second floor",
        "status": "passed",
        "start_time": 1796156628,
        "stop_time": 1796156918,
        "test_stand": {"timezone": "America/Toronto"},
        "dut": {},
        "process": {},
        "modules": {
            "laser/test_power": {
                "name": "Laser power",
                "status": "passed",
                "group": "main",
                "start_time": 1796156628,
                "stop_time": 1796156743,
                "cases": {
                    f"test_step_{number}": {
                        "name": f"Step {number}",
                        "status": "passed",
                        "group": "main",
                        "start_time": 1796156742,
                        "stop_time": 1796156743,
                    }
                    for number in range(1, 61)
                },
            },
        },
    }
    report = ResultRunStore.model_validate(document)
    generated_at = datetime(2026, 12, 3, 16, 40, tzinfo=timezone.utc)

    pdf = build_run_pdf(report, lambda _photo_id: None, generated_at)

    pages = PdfReader(io.BytesIO(pdf)).pages
    assert pages[1].extract_text().splitlines()[0] == "Bench of the second floor"


def test_given_a_text_holding_the_page_count_alias_when_reported_then_it_is_kept():
    document = {
        "_id": "1796156919811",
        "_rev": "1",
        "name": "Bench {nb}",
        "status": "failed",
        "start_time": 1796156628,
        "stop_time": 1796156918,
        "test_stand": {"timezone": "America/Toronto"},
        "dut": {},
        "process": {},
        "modules": {
            "laser/test_power": {
                "name": "Laser power",
                "status": "failed",
                "group": "main",
                "start_time": 1796156628,
                "stop_time": 1796156743,
                "cases": {
                    "test_count": {
                        "name": "Count {nb} items",
                        "status": "failed",
                        "group": "main",
                        "start_time": 1796156742,
                        "stop_time": 1796156743,
                        "assertion_msg": "KeyError: '{nb}'",
                    },
                },
            },
        },
    }
    report = ResultRunStore.model_validate(document)
    generated_at = datetime(2026, 12, 3, 16, 40, tzinfo=timezone.utc)

    pdf = build_run_pdf(report, lambda _photo_id: None, generated_at)

    lines = PdfReader(io.BytesIO(pdf)).pages[0].extract_text().splitlines()
    assert lines[0] == "FAILEDBench {nb}"
    assert "1.1  Count {nb} items 1 s failed" in lines
    assert "KeyError: '{nb}'" in lines
    assert lines[-1] == (
        "Run 1796156919811 · report generated 2026-12-03 16:40:00 UTC Page 1 / 1"
    )


@pytest.mark.parametrize("cases_before", [10, 46])
def test_given_a_long_title_at_a_page_foot_when_reported_then_its_status_stays_with_it(
    cases_before: int,
):
    cases = {
        f"test_step_{number}": {
            "name": f"Step {number}",
            "status": "passed",
            "group": "main",
            "start_time": 1796156742,
            "stop_time": 1796156743,
        }
        for number in range(1, cases_before + 1)
    }
    cases["test_long"] = {
        "name": ("Check that the laser head keeps its alignment " * 9).strip(),
        "status": "failed",
        "group": "main",
        "start_time": 1796156000,
        "stop_time": 1796156059,
    }
    document = {
        "_id": "1796156919811",
        "_rev": "1",
        "name": "Bench",
        "status": "failed",
        "start_time": 1796156628,
        "stop_time": 1796156918,
        "test_stand": {"timezone": "America/Toronto"},
        "dut": {},
        "process": {},
        "modules": {
            "module/test_module": {
                "name": "Module",
                "status": "failed",
                "group": "main",
                "start_time": 1796156628,
                "stop_time": 1796156743,
                "cases": cases,
            },
        },
    }
    report = ResultRunStore.model_validate(document)
    generated_at = datetime(2026, 12, 3, 16, 40, tzinfo=timezone.utc)

    pdf = build_run_pdf(report, lambda _photo_id: None, generated_at)

    pages = [page.extract_text() for page in PdfReader(io.BytesIO(pdf)).pages]
    title_start = f"1.{cases_before + 1}  Check that the laser head"
    pages_with_title = [
        index for index, text in enumerate(pages) if title_start in text
    ]
    pages_with_status = [
        index
        for index, text in enumerate(pages)
        if any(line.strip() == "59 s failed" for line in text.splitlines())
    ]
    assert len(pages_with_title) == 1
    assert pages_with_status == pages_with_title


def test_given_more_cases_than_a_page_holds_when_reported_then_pages_are_numbered():
    cases = {
        f"test_step_{number}": {
            "name": f"Step {number}",
            "status": "passed",
            "group": "main",
            "start_time": 1796156742,
            "stop_time": 1796156743,
        }
        for number in range(1, 61)
    }
    document = {
        "_id": "1796156919811",
        "_rev": "1",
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
                "cases": cases,
            },
        },
    }
    report = ResultRunStore.model_validate(document)
    generated_at = datetime(2026, 12, 3, 16, 40, tzinfo=timezone.utc)

    pdf = build_run_pdf(report, lambda _photo_id: None, generated_at)

    pages = PdfReader(io.BytesIO(pdf)).pages
    assert len(pages) == 4
    assert pages[1].extract_text().splitlines()[0] == "Bench"
    assert pages[3].extract_text().splitlines()[-1] == (
        "Run 1796156919811 · report generated 2026-12-03 16:40:00 UTC Page 4 / 4"
    )


@pytest.mark.parametrize(
    ("seconds", "expected"),
    [
        (None, ""),
        (0, "0 s"),
        (59, "59 s"),
        (60, "1 min 00 s"),
        (290, "4 min 50 s"),
        (3600, "1 h 00 min"),
        (3725, "1 h 02 min"),
    ],
)
def test_given_a_duration_when_written_then_it_reads_in_its_largest_units(
    seconds: int | None,
    expected: str,
):
    assert duration_text(seconds) == expected


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        (None, ""),
        (49, "49"),
        (4.182480765284233, "4.18248"),
        (0.5, "0.5"),
        ("ok", "ok"),
    ],
)
def test_given_a_value_when_written_then_a_float_keeps_six_significant_digits(
    value: object,
    expected: str,
):
    assert value_text(value) == expected


@pytest.mark.parametrize(
    ("limits", "expected"),
    [
        ({}, ""),
        ({"operation": "eq", "comparison_value": 5}, "= 5"),
        ({"operation": "ne", "comparison_value": 5}, "≠ 5"),
        ({"operation": "gt", "comparison_value": 5}, "> 5"),
        ({"operation": "ge", "comparison_value": 5}, "≥ 5"),
        ({"operation": "lt", "comparison_value": 0.5}, "< 0.5"),
        ({"operation": "le", "comparison_value": 1.0}, "≤ 1"),
        ({"operation": "gtlt", "lower_limit": 4, "upper_limit": 6}, "4 < x < 6"),
        ({"operation": "gele", "lower_limit": 4, "upper_limit": 6}, "4 ≤ x ≤ 6"),
        ({"operation": "gelt", "lower_limit": 4, "upper_limit": 6}, "4 ≤ x < 6"),
        ({"operation": "gtle", "lower_limit": 4, "upper_limit": 6}, "4 < x ≤ 6"),
        (
            {"operation": "ltgt", "lower_limit": 4, "upper_limit": 6},
            "x < 4 or x > 6",
        ),
        (
            {"operation": "lege", "lower_limit": 4, "upper_limit": 6},
            "x ≤ 4 or x ≥ 6",
        ),
        (
            {"operation": "legt", "lower_limit": 4, "upper_limit": 6},
            "x ≤ 4 or x > 6",
        ),
        (
            {"operation": "ltge", "lower_limit": 4, "upper_limit": 6},
            "x < 4 or x ≥ 6",
        ),
    ],
)
def test_given_a_numeric_measurement_when_its_limit_is_written_then_it_is_an_inequality(
    limits: dict,
    expected: str,
):
    measurement = NumericMeasurement(value=4.2, **limits)

    assert limit_text(measurement) == expected


def test_given_a_text_measurement_when_its_limit_is_written_then_it_names_the_text():
    measurement = StringMeasurement(
        value="widens",
        operation="eq",
        comparison_value="widens",
    )

    assert limit_text(measurement) == "= widens"


def test_given_the_report_fonts_then_they_ship_inside_a_package_of_the_wheel():
    # `only-packages` in the build leaves out a folder without an __init__.py.
    assert REGULAR_FONT.is_file()
    assert BOLD_FONT.is_file()
    assert (FONT_DIRECTORY / "__init__.py").is_file()
    assert (FONT_DIRECTORY / "LICENSE_DEJAVU").is_file()
