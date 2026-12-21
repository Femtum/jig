# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)
"""The run documents of JSON storage, as the panel polls and opens them."""

from __future__ import annotations

import logging
from dataclasses import dataclass
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Header
from fastapi.responses import JSONResponse, Response

from jig.common.config import ConfigManager, StorageType
from jig.jig_panel.json_rows import RowScope, read_row, read_rows, row_tag, rows_tag

logger = logging.getLogger(__name__)

router = APIRouter()


@dataclass(frozen=True)
class Statestore:
    """Where JSON storage keeps the run documents, and which one is the live run."""

    directory: Path
    live_doc_id: str


def configured_statestore() -> Statestore | None:
    """The statestore of the configured JSON storage; None for CouchDB."""
    config_manager = ConfigManager()
    database = config_manager.config.database
    if database.storage_type != StorageType.JSON:
        return None
    storage_path = Path(database.storage_path)
    if not storage_path.is_absolute():
        storage_path = config_manager.tests_path / storage_path
    return Statestore(storage_path / "storage" / "statestore", database.doc_id)


ConfiguredStatestore = Annotated[Statestore | None, Depends(configured_statestore)]
HeldTag = Annotated[str | None, Header(alias="If-None-Match")]


@router.get("/api/json_data", response_model=None)
def get_json_data(
    statestore: ConfiguredStatestore,
    if_none_match: HeldTag = None,
    scope: RowScope = RowScope.ALL,
) -> dict | Response:
    """Get test run data from JSON storage.

    Args:
        statestore (Statestore | None): the configured statestore.
        if_none_match (str | None): the tag of the rows the panel holds.
        scope (RowScope): `live` for the run in progress alone, which the
            panel polls twice a second; `all` adds the finished runs, as
            summaries.

    Returns:
        dict | Response: the rows, or 304 when none of their files changed.
    """
    if statestore is None:
        return {"error": "JSON storage not configured"}
    try:
        tag = rows_tag(statestore.directory, statestore.live_doc_id, scope)
        if _matches(if_none_match, tag):
            return Response(status_code=304, headers=_revalidated(tag))
        rows = read_rows(statestore.directory, statestore.live_doc_id, scope)
        return JSONResponse(
            {"rows": rows, "total_rows": len(rows)},
            headers=_revalidated(tag),
        )
    except Exception as exc:
        logger.exception("Error reading JSON storage")
        return {"error": str(exc), "rows": [], "total_rows": 0}


@router.get("/api/json_data/{doc_id}", response_model=None)
def get_json_row(
    doc_id: str,
    statestore: ConfiguredStatestore,
    if_none_match: HeldTag = None,
) -> Response:
    """Get one stored document from JSON storage, whole.

    A finished run is listed by its summary; the panel asks for its document
    when it is opened.

    Args:
        doc_id (str): id of the document.
        statestore (Statestore | None): the configured statestore.
        if_none_match (str | None): the tag of the document the panel holds.

    Returns:
        Response: the row, or 304 when its file did not change.

    Raises:
        HTTPException: 404 if no document is stored under the id, or the
            storage is not JSON.
    """
    if statestore is None:
        raise HTTPException(status_code=404, detail="JSON storage not configured")
    tag = row_tag(statestore.directory, doc_id)
    if _matches(if_none_match, tag):
        return Response(status_code=304, headers=_revalidated(tag))
    row = read_row(statestore.directory, doc_id)
    if row is None:
        detail = f"No document is stored under {doc_id!r}"
        raise HTTPException(status_code=404, detail=detail)
    return JSONResponse(row, headers=_revalidated(tag))


def _matches(if_none_match: str | None, tag: str) -> bool:
    # A proxy may weaken a tag (W/"..."): it still names the same rows.
    held_tags = (if_none_match or "").split(",")
    held = {held_tag.strip().removeprefix("W/") for held_tag in held_tags}
    return tag in held


def _revalidated(tag: str) -> dict[str, str]:
    # The panel holds the rows and revalidates them itself: a browser copy
    # would only double them.
    return {"ETag": tag, "Cache-Control": "no-store"}
