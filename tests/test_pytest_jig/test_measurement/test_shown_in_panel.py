import pytest
from pydantic import ValidationError

from jig import ComparisonOperation as CompOp, NumericMeasurement, StringMeasurement
from jig.pytest_jig.db.schema.v1 import ResultRunStore


def test_given_no_display_flag_when_a_numeric_measurement_is_made_then_it_is_shown():
    value = 99.8

    measurement = NumericMeasurement(value=value)

    assert measurement.is_shown_in_panel is True


def test_given_no_display_flag_when_a_string_measurement_is_made_then_it_is_shown():
    value = "1.2.1"

    measurement = StringMeasurement(value=value)

    assert measurement.is_shown_in_panel is True


def test_given_a_hidden_numeric_measurement_out_of_its_limits_when_made_then_it_fails():
    value = 97.0
    is_shown_in_panel = False

    measurement = NumericMeasurement(
        value=value,
        operation=CompOp.GELE,
        lower_limit=99,
        upper_limit=101,
        is_shown_in_panel=is_shown_in_panel,
    )

    assert (measurement.result, measurement.is_shown_in_panel) == (False, False)


def test_given_a_hidden_string_measurement_that_matches_when_made_then_it_passes():
    value = "PASS"
    is_shown_in_panel = False

    measurement = StringMeasurement(
        value=value,
        operation=CompOp.EQ,
        comparison_value="PASS",
        is_shown_in_panel=is_shown_in_panel,
    )

    assert (measurement.result, measurement.is_shown_in_panel) == (True, False)


def test_given_a_display_flag_that_is_not_a_boolean_when_made_then_it_is_refused():
    value = 99.8
    is_shown_in_panel = "sometimes"

    with pytest.raises(ValidationError, match="is_shown_in_panel"):
        NumericMeasurement(value=value, is_shown_in_panel=is_shown_in_panel)


def test_given_a_stored_run_with_a_hidden_measurement_when_dumped_then_read_back_hidden():
    document = {
        "_id": "1796156919811",
        "_rev": "1",
        "name": "Bench",
        "status": "passed",
        "start_time": 1796156628,
        "stop_time": 1796156918,
        "test_stand": {},
        "dut": {},
        "process": {},
        "modules": {
            "laser/test_pulses": {
                "name": "Pulse emission",
                "status": "passed",
                "group": "main",
                "start_time": 1796156628,
                "stop_time": 1796156918,
                "cases": {
                    "test_rate": {
                        "name": "Rate",
                        "status": "passed",
                        "group": "main",
                        "start_time": 1796156628,
                        "stop_time": 1796156918,
                        "measurements": [
                            {
                                "type": "numeric",
                                "name": "Pulse rate",
                                "value": 99.8,
                                "unit": "kHz",
                                "is_shown_in_panel": False,
                            },
                        ],
                    },
                },
            },
        },
    }

    stored = ResultRunStore.model_validate(document).model_dump(by_alias=True)

    read_back = ResultRunStore.model_validate(stored)
    measurement = read_back.modules["laser/test_pulses"].cases["test_rate"].measurements[0]
    assert (measurement.name, measurement.value, measurement.is_shown_in_panel) == (
        "Pulse rate",
        99.8,
        False,
    )
