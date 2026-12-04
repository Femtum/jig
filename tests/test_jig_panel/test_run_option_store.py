# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

from __future__ import annotations

import json
from typing import TYPE_CHECKING

import pytest
from pydantic import ValidationError

from jig.common.config import JigConfig, RunOptionChoiceConfig, RunOptionConfig
from jig.jig_panel.run_options.run_option_store import (
    ChosenRunOption,
    RunOptionError,
    RunOptionNotFoundError,
    RunOptionStore,
)
from jig.jig_panel.stand_file import StandFileError

if TYPE_CHECKING:
    from pathlib import Path


def test_given_nothing_chosen_when_read_then_every_option_has_its_default(
    tmp_path: Path,
):
    options = [
        RunOptionConfig(
            name="results",
            label="Results",
            choices=[
                RunOptionChoiceConfig(value="datastore", label="Datastore"),
                RunOptionChoiceConfig(value="local", label="Local"),
            ],
            default="datastore",
        ),
        RunOptionConfig(
            name="speed",
            label="Speed",
            choices=[
                RunOptionChoiceConfig(value="slow", label="Slow"),
                RunOptionChoiceConfig(value="fast", label="Fast"),
            ],
            default="fast",
        ),
    ]
    store = RunOptionStore(tmp_path / "run_options.json", options)

    chosen = store.chosen()

    assert chosen == (
        ChosenRunOption(option=options[0], value="datastore"),
        ChosenRunOption(option=options[1], value="fast"),
    )
    assert store.start_args() == {"option.results": "datastore", "option.speed": "fast"}
    assert not (tmp_path / "run_options.json").exists()


def test_given_a_choice_when_chosen_then_it_is_stored_and_handed_to_runs(
    tmp_path: Path,
):
    options = [
        RunOptionConfig(
            name="results",
            label="Results",
            choices=[
                RunOptionChoiceConfig(value="datastore", label="Datastore"),
                RunOptionChoiceConfig(value="local", label="Local"),
            ],
            default="datastore",
        ),
        RunOptionConfig(
            name="speed",
            label="Speed",
            choices=[
                RunOptionChoiceConfig(value="slow", label="Slow"),
                RunOptionChoiceConfig(value="fast", label="Fast"),
            ],
            default="fast",
        ),
    ]
    store = RunOptionStore(tmp_path / ".jig" / "run_options.json", options)

    store.choose("results", "local")

    assert store.chosen() == (
        ChosenRunOption(option=options[0], value="local"),
        ChosenRunOption(option=options[1], value="fast"),
    )
    assert store.start_args() == {"option.results": "local", "option.speed": "fast"}
    assert json.loads((tmp_path / ".jig" / "run_options.json").read_text()) == {
        "values": {"results": "local"},
    }


def test_given_two_choices_when_chosen_in_turn_then_the_first_is_kept(
    tmp_path: Path,
):
    options = [
        RunOptionConfig(
            name="results",
            label="Results",
            choices=[
                RunOptionChoiceConfig(value="datastore", label="Datastore"),
                RunOptionChoiceConfig(value="local", label="Local"),
            ],
            default="datastore",
        ),
        RunOptionConfig(
            name="speed",
            label="Speed",
            choices=[
                RunOptionChoiceConfig(value="slow", label="Slow"),
                RunOptionChoiceConfig(value="fast", label="Fast"),
            ],
            default="fast",
        ),
    ]
    store = RunOptionStore(tmp_path / "run_options.json", options)
    store.choose("results", "local")

    store.choose("speed", "slow")

    assert store.start_args() == {"option.results": "local", "option.speed": "slow"}
    assert json.loads((tmp_path / "run_options.json").read_text()) == {
        "values": {"results": "local", "speed": "slow"},
    }


def test_given_a_stored_choice_the_project_no_longer_offers_when_read_then_the_default(
    tmp_path: Path,
):
    options = [
        RunOptionConfig(
            name="results",
            label="Results",
            choices=[
                RunOptionChoiceConfig(value="datastore", label="Datastore"),
                RunOptionChoiceConfig(value="local", label="Local"),
            ],
            default="datastore",
        ),
    ]
    path = tmp_path / "run_options.json"
    path.write_text('{"values": {"results": "cloud", "removed": "yes"}}')
    store = RunOptionStore(path, options)

    chosen = store.chosen()

    assert chosen == (ChosenRunOption(option=options[0], value="datastore"),)
    assert store.start_args() == {"option.results": "datastore"}


def test_given_no_declared_option_when_read_then_nothing_is_handed_and_no_file_is_read(
    tmp_path: Path,
):
    options: list[RunOptionConfig] = []
    path = tmp_path / "run_options.json"
    path.write_text("not json")
    store = RunOptionStore(path, options)

    chosen = store.chosen()

    assert chosen == ()
    assert store.start_args() == {}


def test_given_an_option_the_project_does_not_declare_when_chosen_then_not_found(
    tmp_path: Path,
):
    options = [
        RunOptionConfig(
            name="results",
            label="Results",
            choices=[
                RunOptionChoiceConfig(value="datastore", label="Datastore"),
                RunOptionChoiceConfig(value="local", label="Local"),
            ],
            default="datastore",
        ),
    ]
    store = RunOptionStore(tmp_path / "run_options.json", options)

    with pytest.raises(RunOptionNotFoundError, match="No run option is named 'speed'"):
        store.choose("speed", "fast")

    assert not (tmp_path / "run_options.json").exists()


def test_given_a_value_that_is_not_a_choice_when_chosen_then_refused_and_nothing_stored(
    tmp_path: Path,
):
    options = [
        RunOptionConfig(
            name="results",
            label="Results",
            choices=[
                RunOptionChoiceConfig(value="datastore", label="Datastore"),
                RunOptionChoiceConfig(value="local", label="Local"),
            ],
            default="datastore",
        ),
    ]
    store = RunOptionStore(tmp_path / "run_options.json", options)

    with pytest.raises(
        RunOptionError,
        match="'cloud' is not a choice of Results: datastore, local",
    ):
        store.choose("results", "cloud")

    assert not (tmp_path / "run_options.json").exists()


@pytest.mark.parametrize(
    ("content", "message"),
    [
        ("not json", "cannot be read"),
        ("[]", "not the choices of run options"),
        ("{}", "not the choices of run options"),
        ('{"values": ["local"]}', "not the choices of run options"),
        ('{"values": {"results": 3}}', "not the choices of run options"),
    ],
)
def test_given_a_file_the_store_did_not_write_when_read_then_it_is_refused_not_reset(
    tmp_path: Path,
    content: str,
    message: str,
):
    options = [
        RunOptionConfig(
            name="results",
            label="Results",
            choices=[
                RunOptionChoiceConfig(value="datastore", label="Datastore"),
                RunOptionChoiceConfig(value="local", label="Local"),
            ],
            default="datastore",
        ),
    ]
    path = tmp_path / "run_options.json"
    path.write_text(content, encoding="utf-8")

    with pytest.raises(StandFileError, match=rf"run_options\.json: {message}"):
        RunOptionStore(path, options).chosen()

    assert path.read_text(encoding="utf-8") == content


@pytest.mark.parametrize(
    ("option", "message"),
    [
        (
            {
                "name": "Results",
                "label": "Results",
                "choices": [
                    {"value": "datastore", "label": "Datastore"},
                    {"value": "local", "label": "Local"},
                ],
                "default": "datastore",
            },
            "A run option name must be lowercase letters",
        ),
        (
            {
                "name": "results",
                "label": "Results",
                "choices": [{"value": "datastore", "label": "Datastore"}],
                "default": "datastore",
            },
            "A run option needs at least two choices",
        ),
        (
            {
                "name": "results",
                "label": "Results",
                "choices": [
                    {"value": "datastore", "label": "Datastore"},
                    {"value": "datastore", "label": "Local"},
                ],
                "default": "datastore",
            },
            "Two choices of a run option share a value",
        ),
        (
            {
                "name": "results",
                "label": "Results",
                "choices": [
                    {"value": "datastore", "label": "Datastore"},
                    {"value": "on disk", "label": "Local"},
                ],
                "default": "datastore",
            },
            "The value of a run option choice must be lowercase letters",
        ),
        (
            {
                "name": "results",
                "label": "Results",
                "choices": [
                    {"value": "datastore", "label": "Datastore"},
                    {"value": "local", "label": "Local"},
                ],
                "default": "cloud",
            },
            "The default of run option 'results', 'cloud', is not one of its choices",
        ),
    ],
)
def test_given_a_run_option_a_project_cannot_declare_when_read_then_refused(
    option: dict,
    message: str,
):
    with pytest.raises(ValidationError, match=message):
        RunOptionConfig(**option)


def test_given_two_run_options_of_one_name_when_the_config_is_read_then_refused():
    run_options = [
        {
            "name": "results",
            "label": "Results",
            "choices": [
                {"value": "datastore", "label": "Datastore"},
                {"value": "local", "label": "Local"},
            ],
            "default": "datastore",
        },
        {
            "name": "results",
            "label": "Other",
            "choices": [
                {"value": "slow", "label": "Slow"},
                {"value": "fast", "label": "Fast"},
            ],
            "default": "fast",
        },
    ]

    with pytest.raises(ValidationError, match="Two run options share a name"):
        JigConfig(run_options=run_options)
