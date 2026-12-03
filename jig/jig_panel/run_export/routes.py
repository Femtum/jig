# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)
"""The routes that export a finished run from JSON storage."""

from __future__ import annotations

import tempfile
from pathlib import Path
from typing import IO, TYPE_CHECKING

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse

from jig.jig_panel.run_export.run_archive import archive_name, write_run_archive
from jig.jig_panel.run_export.stored_run import (
    RunNotFoundError,
    RunUnreadableError,
    StoredRun,
    find_stored_run,
)
from jig.pytest_jig.utils import photo_store

if TYPE_CHECKING:
    from collections.abc import Iterator

router = APIRouter()

# An archive smaller than this is built in memory; a run with many photos
# goes to a temporary file instead.
ARCHIVE_MEMORY_BYTES = 16 * 1024 * 1024
DOWNLOAD_CHUNK_BYTES = 1024 * 1024


@router.get("/api/runs/{run_id}/export.zip")
def get_run_archive(run_id: str) -> StreamingResponse:
    """The data of a finished run as a zip archive, one folder per case.

    Returns:
        StreamingResponse: the archive, as a download named after the run.

    Raises:
        HTTPException: 404 if no finished run is stored under the id, 422 if
            the stored run cannot be read.
    """
    run = _stored_run(run_id)
    archive = tempfile.SpooledTemporaryFile(max_size=ARCHIVE_MEMORY_BYTES)  # noqa: SIM115
    try:
        write_run_archive(run, archive, _photo_file)
    except BaseException:
        archive.close()
        raise
    archive.seek(0)
    return StreamingResponse(
        _chunks_then_close(archive),
        media_type="application/zip",
        headers=_download_headers(f"{archive_name(run.report)}.zip"),
    )


def _stored_run(run_id: str) -> StoredRun:
    try:
        return find_stored_run(run_id)
    except RunNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except RunUnreadableError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


def _photo_file(photo_id: str) -> Path | None:
    try:
        stored = Path(photo_store.find_photo(photo_id).path)
    except photo_store.PhotoError:
        return None
    return stored if stored.is_file() else None


def _download_headers(file_name: str) -> dict[str, str]:
    return {"Content-Disposition": f'attachment; filename="{file_name}"'}


def _chunks_then_close(content: IO[bytes]) -> Iterator[bytes]:
    try:
        while chunk := content.read(DOWNLOAD_CHUNK_BYTES):
            yield chunk
    finally:
        content.close()
