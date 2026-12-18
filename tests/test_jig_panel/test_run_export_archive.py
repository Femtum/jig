# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

import io
import json
import zipfile
from pathlib import Path

import pytest

from jig.jig_panel.run_export.run_archive import (
    archive_name,
    portable_name,
    write_run_archive,
)
from jig.jig_panel.run_export.stored_run import StoredRun
from jig.pytest_jig.db.schema.v1 import ResultRunStore


def test_given_a_run_when_archived_then_each_case_has_its_folder_in_run_order():
    document = {
        "_id": "1796156919811",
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
                    },
                },
            },
        },
    }
    run = StoredRun(
        report=ResultRunStore.model_validate({"_rev": "1", **document}),
        document=document,
    )
    destination = io.BytesIO()

    write_run_archive(run, destination, lambda _photo_id: None)

    with zipfile.ZipFile(destination) as archive:
        assert archive.namelist() == [
            "Bench_20261201-152348/run.json",
            "Bench_20261201-152348/summary.csv",
            "Bench_20261201-152348/measurements.csv",
            "Bench_20261201-152348/01_Laser_power/01_Warm_up/case.json",
            "Bench_20261201-152348/01_Laser_power/02_Power_at_50/case.json",
        ]
        assert json.loads(archive.read("Bench_20261201-152348/run.json")) == document
        assert json.loads(
            archive.read("Bench_20261201-152348/01_Laser_power/01_Warm_up/case.json"),
        ) == {
            "name": "Warm up",
            "status": "passed",
            "group": "setup",
            "start_time": 1796156628,
            "stop_time": 1796156742,
        }
        assert archive.read("Bench_20261201-152348/summary.csv").decode(
            "utf-8-sig",
        ).splitlines() == [
            "folder,module,case,group,status,started,stopped,duration_s,failure",
            "01_Laser_power/01_Warm_up,Laser power,Warm up,setup,passed,"
            "2026-12-01T15:23:48-05:00,2026-12-01T15:25:42-05:00,114,",
            "01_Laser_power/02_Power_at_50,Laser power,Power at 50 %,main,failed,"
            '2026-12-01T15:25:42-05:00,2026-12-01T15:25:43-05:00,1,"AssertionError: '
            '4.2 W, expected 5 ± 0.5"',
        ]
        assert {info.date_time for info in archive.infolist()} == {
            (2026, 12, 1, 15, 28, 38),
        }


def test_given_measurements_when_archived_then_the_run_and_the_case_list_them():
    document = {
        "_id": "1796156919811",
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
                            {
                                "type": "string",
                                "name": "Head serial",
                                "value": "LH-0007",
                            },
                        ],
                    },
                },
            },
        },
    }
    run = StoredRun(
        report=ResultRunStore.model_validate({"_rev": "1", **document}),
        document=document,
    )
    destination = io.BytesIO()

    write_run_archive(run, destination, lambda _photo_id: None)

    with zipfile.ZipFile(destination) as archive:
        assert archive.read("Bench_20261201-152348/measurements.csv").decode(
            "utf-8-sig",
        ).splitlines() == [
            "folder,module,case,name,value,unit,operation,comparison_value,"
            "lower_limit,upper_limit,result",
            "01_Laser_power/01_Power,Laser power,Power,Average power,4.2,W,gele,,"
            "4.5,5.5,failed",
            "01_Laser_power/01_Power,Laser power,Power,Head serial,LH-0007,,,,,,",
        ]
        assert archive.read(
            "Bench_20261201-152348/01_Laser_power/01_Power/measurements.csv",
        ).decode("utf-8-sig").splitlines() == [
            "name,value,unit,operation,comparison_value,lower_limit,upper_limit,result",
            "Average power,4.2,W,gele,,4.5,5.5,failed",
            "Head serial,LH-0007,,,,,,",
        ]


def test_given_a_measurement_hidden_from_the_panel_when_archived_then_it_is_listed():
    document = {
        "_id": "1796156919811",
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
    run = StoredRun(
        report=ResultRunStore.model_validate({"_rev": "1", **document}),
        document=document,
    )
    destination = io.BytesIO()

    write_run_archive(run, destination, lambda _photo_id: None)

    with zipfile.ZipFile(destination) as archive:
        assert archive.read(
            "Bench_20261201-152348/01_Pulse_emission/01_Rate/measurements.csv",
        ).decode("utf-8-sig").splitlines() == [
            "name,value,unit,operation,comparison_value,lower_limit,upper_limit,result",
            "Pulse rate,99.8,kHz,gele,,99,101,passed",
        ]


def test_given_a_chart_and_attached_data_when_archived_then_each_is_a_case_file():
    document = {
        "_id": "1796156919811",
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
                            "marker_name": ["Measured", None],
                            "x_data": [[10, 20, None, 40], [10, 40]],
                            "y_data": [[1.5, 2.5, None, 4.5], [1.0, 4.0]],
                        },
                        "artifact": {"setpoints": [10, 20, 40]},
                    },
                },
            },
        },
    }
    run = StoredRun(
        report=ResultRunStore.model_validate({"_rev": "1", **document}),
        document=document,
    )
    destination = io.BytesIO()

    write_run_archive(run, destination, lambda _photo_id: None)

    with zipfile.ZipFile(destination) as archive:
        assert archive.read(
            "Bench_20261201-152348/01_Laser_power/01_Sweep/chart.csv",
        ).decode("utf-8-sig").splitlines() == [
            "series,x,y",
            "Measured,10,1.5",
            "Measured,20,2.5",
            "Measured,,",
            "Measured,40,4.5",
            "series 2,10,1.0",
            "series 2,40,4.0",
        ]
        assert json.loads(
            archive.read("Bench_20261201-152348/01_Laser_power/01_Sweep/artifact.json"),
        ) == {"setpoints": [10, 20, 40]}


def test_given_photos_when_archived_then_stored_ones_are_copied_and_lost_ones_listed(
    tmp_path: Path,
):
    document = {
        "_id": "1796156919811",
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
    run = StoredRun(
        report=ResultRunStore.model_validate({"_rev": "1", **document}),
        document=document,
    )
    stored_photo = tmp_path / "8ab47199b69041f0849e49e19a3f8823.jpg"
    stored_photo.write_bytes(b"\xff\xd8\xff crate")
    photo_files = {"8ab47199b69041f0849e49e19a3f8823": stored_photo}
    destination = io.BytesIO()

    write_run_archive(run, destination, photo_files.get)

    with zipfile.ZipFile(destination) as archive:
        assert (
            archive.read(
                "Bench_20261201-152348/01_Reception/01_Crates/photos/"
                "01_8ab47199b69041f0849e49e19a3f8823.jpg",
            )
            == b"\xff\xd8\xff crate"
        )
        assert archive.read("Bench_20261201-152348/missing_files.txt").decode() == (
            "01_Reception/01_Crates/photos: photo 7a0906e716794a6da8927f1c241b645f\n"
        )


def test_given_extra_files_when_archived_then_they_sit_at_the_top_of_the_archive():
    document = {
        "_id": "1796156919811",
        "name": "Bench",
        "status": "passed",
        "start_time": 1796156628,
        "stop_time": 1796156918,
        "test_stand": {"timezone": "America/Toronto"},
        "dut": {},
        "process": {},
        "modules": {},
    }
    run = StoredRun(
        report=ResultRunStore.model_validate({"_rev": "1", **document}),
        document=document,
    )
    destination = io.BytesIO()

    write_run_archive(
        run,
        destination,
        lambda _photo_id: None,
        extra_files={"report.pdf": b"%PDF-1.4"},
    )

    with zipfile.ZipFile(destination) as archive:
        assert archive.namelist() == [
            "Bench_20261201-152348/report.pdf",
            "Bench_20261201-152348/run.json",
            "Bench_20261201-152348/summary.csv",
            "Bench_20261201-152348/measurements.csv",
        ]
        assert archive.read("Bench_20261201-152348/report.pdf") == b"%PDF-1.4"


def test_given_a_run_that_never_started_when_named_then_its_id_stands_for_the_time():
    document = {
        "_id": "1796156919811",
        "name": "Bench",
        "status": "stopped",
        "start_time": None,
        "stop_time": None,
        "test_stand": {},
        "dut": {},
        "process": {},
        "modules": {},
    }
    report = ResultRunStore.model_validate({"_rev": "1", **document})

    name = archive_name(report)

    assert name == "Bench_1796156919811"


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Réception: colis", "Reception_colis"),
        ("2. Laser package: all parts", "2._Laser_package_all_parts"),
        ("../../etc/passwd", "etc_passwd"),
        ("测试", "unnamed"),
        ("a" * 80, "a" * 60),
    ],
)
def test_given_a_name_when_made_portable_then_only_safe_characters_remain(
    text: str,
    expected: str,
):
    assert portable_name(text, fallback="unnamed") == expected
