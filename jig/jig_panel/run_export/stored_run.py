# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)
"""A finished run read back from JSON storage, to be exported."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from typing import TYPE_CHECKING, Any

from pydantic import ValidationError

from jig.pytest_jig.db.schema.v1 import ResultRunStore
from jig.pytest_jig.utils import photo_store

if TYPE_CHECKING:
    from collections.abc import Mapping
    from pathlib import Path

RUNSTORE_DIRECTORY_NAME = "runstore"

# A finished run is stored under the millisecond it ended at. The run in
# progress is stored under the panel's host and port, and is never exported.
_FINISHED_RUN_ID = re.compile(r"^[0-9]+$")


class RunNotFoundError(LookupError):
    """No finished run is stored under the id."""


class RunUnreadableError(ValueError):
    """A stored run is not a run report this version of Jig understands."""


@dataclass(frozen=True)
class StoredRun:
    """A finished run: validated to read from, and as stored to hand over."""

    report: ResultRunStore
    document: Mapping[str, Any]


def runstore_directory() -> Path:
    """Where finished runs are kept: beside the photos, in JSON storage."""
    return photo_store.photo_directory().parent / RUNSTORE_DIRECTORY_NAME


def find_stored_run(run_id: str, directory: Path | None = None) -> StoredRun:
    """Read a finished run from JSON storage.

    Args:
        run_id (str): the id the run is stored under.
        directory (Path | None): the folder of stored runs; the configured
            one by default.

    Returns:
        StoredRun: the run.

    Raises:
        RunNotFoundError: If the id is not that of a finished run, or no run
            is stored under it.
        RunUnreadableError: If the stored file is not a valid run report.
    """
    if not _FINISHED_RUN_ID.fullmatch(run_id):
        msg = f"{run_id!r} is not the id of a finished run"
        raise RunNotFoundError(msg)
    path = (directory or runstore_directory()) / f"{run_id}.json"
    try:
        document = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError as error:
        msg = f"No run is stored under {run_id}"
        raise RunNotFoundError(msg) from error
    # ValueError covers both text that is not JSON and bytes that are not UTF-8.
    except (OSError, ValueError) as error:
        msg = f"Run {run_id} cannot be read: {error}"
        raise RunUnreadableError(msg) from error
    if not isinstance(document, dict):
        msg = f"Run {run_id} is stored as {type(document).__name__}, not an object"
        raise RunUnreadableError(msg)
    try:
        # A finished run is saved without the revision the schema requires.
        report = ResultRunStore.model_validate({"_rev": run_id, **document})
    except ValidationError as error:
        msg = f"Run {run_id} is not a valid run report: {error}"
        raise RunUnreadableError(msg) from error
    return StoredRun(report=report, document=document)
