# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)
"""The choices of a namespace value, asked of the test project.

A field that names an `options_module` is a choice: the panel shows a list
instead of an input. What is in the list is the project's to say, and may
depend on the values typed so far: the tenants of the datastore at the
address above, for instance. Jig knows none of that, so it runs the module
the way it runs the tests, with the panel's interpreter and in the tests
directory, and reads the choices the module prints.

The module is sent one JSON object on its standard input:

    {"field": "tenant", "values": {"datastore_api_host": "station-d"}}

and prints one on its standard output:

    {"options": [{"value": "0f3c", "label": "Station-D"}]}

When it cannot list them it exits with a status other than 0; the last line
it wrote to its standard error is the reason shown to the operator.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
from collections.abc import Callable
from dataclasses import dataclass
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from collections.abc import Mapping
    from pathlib import Path

    from jig.common.config import NamespaceFieldConfig

# Long enough for a module that asks a machine on the network, short enough
# that an operator in front of the form is not left wondering.
OPTIONS_TIMEOUT_SECONDS = 15.0


class FieldOptionsError(RuntimeError):
    """The project could not list the choices of a value; says why."""


@dataclass(frozen=True)
class FieldOption:
    """One choice of a namespace value: what is stored, and what is shown."""

    value: str
    label: str


@dataclass(frozen=True)
class ModuleRun:
    """How a run of the project's module ended."""

    exit_status: int
    output: str
    errors: str


#: Runs a module of the project with a text on its standard input.
ModuleRunner = Callable[[str, str], ModuleRun]


def list_field_options(
    field: NamespaceFieldConfig,
    values: Mapping[str, str],
    run_module: ModuleRunner,
) -> tuple[FieldOption, ...]:
    """The choices the project gives for a value, given the values typed so far.

    Args:
        field (NamespaceFieldConfig): the value; it names an `options_module`.
        values (Mapping[str, str]): the other values of the namespace, as
            typed in the form.
        run_module (ModuleRunner): runs the project's module.

    Returns:
        tuple[FieldOption, ...]: the choices, in the order the module gave them.

    Raises:
        FieldOptionsError: If the module fails, or prints something else
            than its choices.
    """
    run = run_module(
        field.options_module,
        json.dumps({"field": field.name, "values": dict(values)}),
    )
    if run.exit_status != 0:
        reason = next(
            (
                line.strip()
                for line in reversed(run.errors.splitlines())
                if line.strip()
            ),
            f"{field.options_module} ended with status {run.exit_status}",
        )
        raise FieldOptionsError(reason)
    try:
        options = json.loads(run.output)["options"]
        return tuple(
            FieldOption(value=_text(option["value"]), label=_text(option["label"]))
            for option in options
        )
    except (ValueError, KeyError, TypeError) as error:
        msg = (
            f"{field.options_module} did not print the choices of {field.label} "
            f'as {{"options": [{{"value": ..., "label": ...}}]}} ({error!r})'
        )
        raise FieldOptionsError(msg) from error


def project_module_runner(tests_directory: Path) -> ModuleRunner:
    """Runs a module of the test project as the tests are run.

    Args:
        tests_directory (Path): where the tests are, and the module is run.

    Returns:
        ModuleRunner: runs `python -m <module>` with the panel's interpreter.
            It raises `FieldOptionsError` when the module takes longer than
            `OPTIONS_TIMEOUT_SECONDS` or cannot be started.
    """

    def run(module: str, request: str) -> ModuleRun:
        try:
            completed = subprocess.run(  # noqa: S603
                [sys.executable, "-m", module],
                input=request,
                capture_output=True,
                text=True,
                encoding="utf-8",
                # A reason in another encoding is shown with the bytes that
                # cannot be read replaced, rather than failing the request.
                errors="replace",
                # The module is Python: this makes it read and write UTF-8
                # whatever the console's code page.
                env={**os.environ, "PYTHONIOENCODING": "utf-8"},
                cwd=tests_directory,
                timeout=OPTIONS_TIMEOUT_SECONDS,
                check=False,
            )
        except subprocess.TimeoutExpired as error:
            msg = f"{module} gave no answer in {OPTIONS_TIMEOUT_SECONDS:g} s"
            raise FieldOptionsError(msg) from error
        except OSError as error:
            msg = f"{module} could not be started: {error}"
            raise FieldOptionsError(msg) from error
        return ModuleRun(
            exit_status=completed.returncode,
            output=completed.stdout,
            errors=completed.stderr,
        )

    return run


def _text(value: object) -> str:
    if not isinstance(value, str):
        msg = f"{value!r} is not text"
        raise TypeError(msg)
    return value
