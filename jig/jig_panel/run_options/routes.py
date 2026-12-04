# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)
"""The routes of the panel's run options: list them, pick a choice."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from jig.common.config import ConfigManager, RunOptionConfig
from jig.jig_panel.run_options.run_option_store import (
    RunOptionError,
    RunOptionNotFoundError,
    RunOptionStore,
)
from jig.jig_panel.stand_file import stand_storage_directory

router = APIRouter()

RUN_OPTIONS_FILE_NAME = "run_options.json"


class RunOptionChoiceBody(BaseModel):
    """The choice of a run option as the panel sends it."""

    value: str


def run_options_config() -> list[RunOptionConfig]:
    """The run options the test project declares."""
    return ConfigManager().config.run_options


def run_option_store() -> RunOptionStore:
    """The choices of this stand: `<storage_path>/run_options.json`."""
    return RunOptionStore(
        stand_storage_directory() / RUN_OPTIONS_FILE_NAME,
        run_options_config(),
    )


def current_run_option_start_args() -> dict[str, str]:
    """What the run options hand a run; nothing when the project has none."""
    return run_option_store().start_args()


@router.get("/api/run-options")
def get_run_options() -> dict:
    """Every run option with its choices and the one runs are started with.

    Returns:
        dict: `options`, empty when the project declares none.
    """
    return _state()


@router.put("/api/run-options/{name}")
def choose_run_option(name: str, body: RunOptionChoiceBody) -> dict:
    """Start the next runs with this choice of an option.

    Raises:
        HTTPException: 404 if the project declares no such option, 422 if
            the value is not one of its choices.
    """
    try:
        run_option_store().choose(name, body.value)
    except RunOptionNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except RunOptionError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return _state()


def _state() -> dict:
    return {
        "options": [
            {**chosen.option.model_dump(), "value": chosen.value}
            for chosen in run_option_store().chosen()
        ],
    }
