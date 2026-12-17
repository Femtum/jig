# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

from __future__ import annotations

import json
import time
from logging import getLogger
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from pathlib import Path


log = getLogger(__name__)

# Windows refuses to replace a file that another process holds open. The panel
# opens the state file each time it reads it, and an antivirus opens it after
# each write, for a few milliseconds each: the write waits for them, two
# seconds at most, rather than fail the test case that made it.
REPLACE_ATTEMPTS = 100
REPLACE_RETRY_SECONDS = 0.02


def update_db(storage_dir: Path, file_path: Path, doc: dict) -> None:
    """Persist in-memory document to JSON file with atomic write."""
    storage_dir.mkdir(parents=True, exist_ok=True)
    temp_file = file_path.with_suffix(".tmp")

    try:
        with temp_file.open("w") as f:
            json.dump(doc, f, indent=2, default=str)
        _replace_once_free(temp_file, file_path)
    except Exception as exc:
        msg = f"Error writing to storage file: {exc}"
        log.exception(msg)
        if temp_file.exists():
            temp_file.unlink()
        raise


def _replace_once_free(temp_file: Path, file_path: Path) -> None:
    for _ in range(REPLACE_ATTEMPTS - 1):
        if _is_replaced(temp_file, file_path):
            return
        time.sleep(REPLACE_RETRY_SECONDS)
    temp_file.replace(file_path)


def _is_replaced(temp_file: Path, file_path: Path) -> bool:
    try:
        temp_file.replace(file_path)
    except PermissionError:
        return False
    return True


def update_doc(file_path: Path, doc: dict) -> dict:
    """Reload document from JSON file to memory."""
    if file_path.exists():
        try:
            with file_path.open("r") as f:
                doc = json.load(f)
        except json.JSONDecodeError as exc:
            msg = f"Error reading storage file: {exc}"
            log.exception(msg)
        except Exception as exc:
            msg = f"Error reading storage file: {exc}"
            log.exception(msg)
            raise
    return doc
