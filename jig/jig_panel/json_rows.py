# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)
"""The run documents the panel polls, read from JSON storage cheaply.

The panel polls twice a second. Every finished run stays in the statestore
folder, and a run stopped while a dialog was open keeps that dialog, image
included, so the folder grows to tens of megabytes. Sending all of it twice a
second works on localhost and stalls a phone on Wi-Fi. So:

- the live document is read on every poll, and can be asked for alone;
- a finished run is read once and cached until its file changes, and its
  dialogs are dropped, since the panel only draws a dialog on the live run.
"""

from __future__ import annotations

import json
import logging
from copy import deepcopy
from enum import Enum
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from pathlib import Path

logger = logging.getLogger(__name__)


class RowScope(str, Enum):
    """Which documents a poll asks for."""

    ALL = "all"
    LIVE = "live"


_history_cache: dict[Path, tuple[float, int, dict]] = {}


def read_rows(
    storage_dir: Path,
    live_doc_id: str,
    scope: RowScope = RowScope.ALL,
) -> list[dict[str, Any]]:
    """The statestore documents, as the rows the panel expects.

    Args:
        storage_dir (Path): the statestore folder.
        live_doc_id (str): id of the document of the run in progress.
        scope (RowScope): every document, or the live one alone.

    Returns:
        list[dict[str, Any]]: one row per readable document.
    """
    if not storage_dir.exists():
        return []
    live_file = storage_dir / f"{live_doc_id}.json"
    files = (
        [live_file] if scope is RowScope.LIVE else sorted(storage_dir.glob("*.json"))
    )
    rows = []
    for json_file in files:
        is_live = json_file == live_file
        data = _read_document(json_file) if is_live else _read_history(json_file)
        if data is None:
            continue
        doc_id = data.get("_id", json_file.stem)
        rows.append(
            {
                "id": doc_id,
                "key": doc_id,
                "value": {"rev": data.get("_rev", "1-0")},
                "doc": data,
            },
        )
    return rows


def without_dialogs(document: dict) -> dict:
    """A finished run without the dialogs it held, which nothing draws any more."""
    stripped = deepcopy(document)
    for module in (stripped.get("modules") or {}).values():
        for case in (module.get("cases") or {}).values():
            if case.get("dialog_box"):
                case["dialog_box"] = {}
    return stripped


def _read_history(json_file: Path) -> dict | None:
    try:
        stat = json_file.stat()
    except OSError:
        return None
    cached = _history_cache.get(json_file)
    if cached and cached[0] == stat.st_mtime and cached[1] == stat.st_size:
        return cached[2]
    data = _read_document(json_file)
    if data is None:
        return None
    data = without_dialogs(data)
    _history_cache[json_file] = (stat.st_mtime, stat.st_size, data)
    return data


def _read_document(json_file: Path) -> dict | None:
    try:
        with json_file.open("r") as file:
            return json.load(file)
    except FileNotFoundError:
        return None
    except (OSError, json.JSONDecodeError) as exc:
        logger.warning(f"Error reading {json_file}: {exc}")
        return None
