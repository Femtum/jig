# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)
"""JSON files the panel keeps on the stand, beside the stored runs.

They hold what the operator chose in the panel: the namespaces, the options
of a run. They live on the stand and not in the test project, so they never
reach its repository.
"""

from __future__ import annotations

import json
import threading
from typing import TYPE_CHECKING

from jig.pytest_jig.utils import photo_store

if TYPE_CHECKING:
    from pathlib import Path

# The panel serves requests from several threads. A change reads a file,
# edits it and writes it back, which two requests must not interleave; and a
# read must not hold the file open while another request moves a new one over
# it, which Windows refuses. Reentrant, since a change reads under the lock.
stand_file_lock = threading.RLock()


class StandFileError(RuntimeError):
    """A file kept on the stand cannot be used as it is; says where and why."""


def stand_storage_directory() -> Path:
    """Where the panel keeps its files: the configured `storage_path`."""
    return photo_store.photo_directory().parents[1]


def read_json(path: Path) -> object | None:
    """The content of a JSON file of the stand, None when it does not exist.

    Raises:
        StandFileError: If the file cannot be read or is not JSON. It is
            never reset silently: it may be the only record of a choice.
    """
    with stand_file_lock:
        if not path.exists():
            return None
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        # ValueError covers both text that is not JSON and bytes that are
        # not UTF-8.
        except (OSError, ValueError) as error:
            msg = f"{path}: cannot be read: {error}"
            raise StandFileError(msg) from error


def write_json(path: Path, content: object) -> None:
    """Replace a JSON file of the stand."""
    with stand_file_lock:
        path.parent.mkdir(parents=True, exist_ok=True)
        # Written beside the file then moved over it, so a crash mid-write
        # cannot leave half a file where the choices were.
        draft = path.with_suffix(".tmp")
        draft.write_text(
            json.dumps(content, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
        draft.replace(path)
