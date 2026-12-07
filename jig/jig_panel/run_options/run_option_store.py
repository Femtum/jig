# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)
"""Run options: choices the operator makes in the panel, handed to each run.

A test project declares in `jig.toml` the options a run has and the choices
of each, for instance where its results are kept. The operator picks a choice
in the panel; it stays picked until changed, on every device showing the
panel, and is handed to every run as a start argument. The choices live in
one JSON file of the stand (`jig.jig_panel.stand_file`).
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import TYPE_CHECKING

from jig.jig_panel.stand_file import (
    StandFileError,
    read_json,
    stand_file_lock,
    write_json,
)

if TYPE_CHECKING:
    from collections.abc import Sequence
    from pathlib import Path

    from jig.common.config import RunOptionConfig

#: Start arguments of the run options are named `option.<name>`.
START_ARG_PREFIX = "option."


class RunOptionError(ValueError):
    """A choice was refused; says which option and why."""


class RunOptionNotFoundError(LookupError):
    """The project declares no run option of that name."""


@dataclass(frozen=True)
class ChosenRunOption:
    """A run option and the choice runs are started with."""

    option: RunOptionConfig
    value: str


class RunOptionStore:
    """The choices made for the run options of a project, in one JSON file.

    Reading raises `StandFileError` when the file is not the JSON this class
    writes; it is never reset silently, since a run would then be started
    with a default the operator had turned away from.

    Args:
        path (Path): the file.
        options (Sequence[RunOptionConfig]): the options the project declares.
    """

    def __init__(self, path: Path, options: Sequence[RunOptionConfig]) -> None:
        self._path = path
        self._options = tuple(options)

    def chosen(self) -> tuple[ChosenRunOption, ...]:
        """Every declared option with its choice, in the order declared.

        An option nothing was chosen for, or whose stored choice the project
        no longer offers, has its default.
        """
        if not self._options:
            return ()
        stored = self._read()
        return tuple(
            ChosenRunOption(
                option=option,
                value=(
                    stored[option.name]
                    if stored.get(option.name) in _values_of(option)
                    else option.default
                ),
            )
            for option in self._options
        )

    def start_args(self) -> dict[str, str]:
        """The choices as the start arguments a run receives."""
        return {
            f"{START_ARG_PREFIX}{chosen.option.name}": chosen.value
            for chosen in self.chosen()
        }

    def choose(self, name: str, value: str) -> None:
        """Start the next runs with this choice of an option.

        Raises:
            RunOptionNotFoundError: If the project declares no such option.
            RunOptionError: If the value is not one of the option's choices.
        """
        option = next((item for item in self._options if item.name == name), None)
        if option is None:
            msg = f"No run option is named {name!r}"
            raise RunOptionNotFoundError(msg)
        if value not in _values_of(option):
            msg = (
                f"{value!r} is not a choice of {option.label}: "
                f"{', '.join(sorted(_values_of(option)))}"
            )
            raise RunOptionError(msg)
        with stand_file_lock:
            write_json(self._path, {"values": {**self._read(), name: value}})

    def _read(self) -> dict[str, str]:
        content = read_json(self._path)
        if content is None:
            return {}
        values = content.get("values") if isinstance(content, dict) else None
        if not isinstance(values, dict) or not all(
            isinstance(key, str) and isinstance(value, str)
            for key, value in values.items()
        ):
            msg = f"{self._path}: not the choices of run options"
            raise StandFileError(msg)
        return values


def _values_of(option: RunOptionConfig) -> frozenset[str]:
    return frozenset(choice.value for choice in option.choices)
