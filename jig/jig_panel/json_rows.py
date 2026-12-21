# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)
"""The run documents the panel polls, read from JSON storage cheaply.

The panel polls twice a second. Every finished run stays in the statestore
folder, and a run stopped while a dialog was open keeps that dialog, image
included, so the folder grows to tens of megabytes. Sending all of it twice a
second works on localhost and stalls a phone on Wi-Fi. So:

- the live document is read on every poll, and can be asked for alone;
- a finished run is read once and cached until its file changes, and its
  dialogs are dropped, since the panel only draws a dialog on the live run;
- a finished run is listed by its summary, which is all the history list
  shows; its whole document, charts included, is sent when it is opened;
- a poll answers "unchanged" (304) when none of its files changed since the
  tag the panel holds, instead of sending the same documents again.
"""

from __future__ import annotations

import hashlib
import json
import logging
import re
from copy import deepcopy
from enum import Enum
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from pathlib import Path

logger = logging.getLogger(__name__)

# A document id is a file name of the statestore folder, never a path.
_DOCUMENT_ID = re.compile(r"^\w[\w.-]*$")
# Changes with the shape of the rows, so a tag of an older Jig never matches.
_ROWS_FORMAT = "summaries-1"
_SUMMARY_KEYS = ("_id", "_rev", "name", "run_name", "status", "start_time", "stop_time")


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

    The run in progress is sent whole. A finished run is sent as its summary,
    its row marked `summary` in its value; `read_row` gives its document.

    Args:
        storage_dir (Path): the statestore folder.
        live_doc_id (str): id of the document of the run in progress.
        scope (RowScope): every document, or the live one alone.

    Returns:
        list[dict[str, Any]]: one row per readable document.
    """
    rows = []
    for json_file in _scope_files(storage_dir, live_doc_id, scope):
        if json_file.stem == live_doc_id:
            data = _read_document(json_file)
            row = None if data is None else _row(data, json_file.stem)
        else:
            data = _read_history(json_file)
            row = None if data is None else _summary_row(data, json_file.stem)
        if row is not None:
            rows.append(row)
    return rows


def read_row(storage_dir: Path, doc_id: str) -> dict[str, Any] | None:
    """One statestore document, whole, as the row the panel expects.

    A finished run is sent without its dialogs, as in `read_rows`.

    Args:
        storage_dir (Path): the statestore folder.
        doc_id (str): id of the document.

    Returns:
        dict[str, Any] | None: the row, or None if no readable document has the id.
    """
    if not _DOCUMENT_ID.fullmatch(doc_id):
        return None
    data = _read_history(storage_dir / f"{doc_id}.json")
    return None if data is None else _row(data, doc_id)


def rows_tag(storage_dir: Path, live_doc_id: str, scope: RowScope) -> str:
    """A tag that changes with any file of the scope, read from file metadata alone.

    Taken before the rows are read: a file written in between then gives a
    tag the next poll no longer matches, never rows the tag claims are current.

    Args:
        storage_dir (Path): the statestore folder.
        live_doc_id (str): id of the document of the run in progress.
        scope (RowScope): every document, or the live one alone.

    Returns:
        str: a quoted HTTP entity tag.
    """
    return _tag(scope.value, _scope_files(storage_dir, live_doc_id, scope))


def row_tag(storage_dir: Path, doc_id: str) -> str:
    """As `rows_tag`, for the one document `read_row` reads.

    Args:
        storage_dir (Path): the statestore folder.
        doc_id (str): id of the document.

    Returns:
        str: a quoted HTTP entity tag.
    """
    files = [storage_dir / f"{doc_id}.json"] if _DOCUMENT_ID.fullmatch(doc_id) else []
    return _tag("row", files)


def run_summary(document: dict) -> dict:
    """What the history list shows of a run, and what finds the stored copy of a run."""
    summary = {key: document[key] for key in _SUMMARY_KEYS if key in document}
    serial_number = (document.get("dut") or {}).get("serial_number")
    if serial_number is not None:
        summary["dut"] = {"serial_number": serial_number}
    return summary


def without_dialogs(document: dict) -> dict:
    """A finished run without the dialogs it held, which nothing draws any more."""
    stripped = deepcopy(document)
    for module in (stripped.get("modules") or {}).values():
        for case in (module.get("cases") or {}).values():
            if case.get("dialog_box"):
                case["dialog_box"] = {}
    return stripped


def _scope_files(storage_dir: Path, live_doc_id: str, scope: RowScope) -> list[Path]:
    if not storage_dir.exists():
        return []
    if scope is RowScope.LIVE:
        return [storage_dir / f"{live_doc_id}.json"]
    return sorted(storage_dir.glob("*.json"))


def _tag(label: str, files: list[Path]) -> str:
    identities = [_file_identity(json_file) for json_file in files]
    digest = hashlib.sha256(repr((_ROWS_FORMAT, label, identities)).encode())
    return f'"{digest.hexdigest()[:32]}"'


def _file_identity(json_file: Path) -> tuple:
    try:
        stat = json_file.stat()
    except OSError:
        return (json_file.name, None)
    # A stored file is replaced, not rewritten in place: the inode changes too.
    return (json_file.name, stat.st_ino, stat.st_mtime_ns, stat.st_size)


def _row(data: dict, file_stem: str) -> dict[str, Any]:
    doc_id = data.get("_id", file_stem)
    return {
        "id": doc_id,
        "key": doc_id,
        "value": {"rev": data.get("_rev", "1-0")},
        "doc": data,
    }


def _summary_row(data: dict, file_stem: str) -> dict[str, Any]:
    row = _row(run_summary(data), file_stem)
    row["value"]["summary"] = True
    return row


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
