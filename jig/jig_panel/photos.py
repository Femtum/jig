# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)
"""The routes of an operator's photos: uploaded by the panel, served back to it."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import FileResponse

from jig.pytest_jig.utils.photo_store import PhotoError, find_photo, save_photo

router = APIRouter()


@router.post("/api/upload_photo")
async def upload_photo(request: Request) -> dict:
    """Store a photo the operator just took, before the dialog is answered.

    The body is the image itself, typed by its `Content-Type`, so no multipart
    parser is needed. The dialog answer later names the photo by the id
    returned here.

    Returns:
        dict: the photo's id, size and SHA-256.

    Raises:
        HTTPException: 400 if the body is not an acceptable photo.
    """
    data = await request.body()
    try:
        photo = save_photo(data, request.headers.get("content-type", ""))
    except PhotoError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"id": photo.id, "bytes": photo.bytes, "sha256": photo.sha256}


@router.get("/api/photos/{photo_id}")
def get_photo(photo_id: str) -> FileResponse:
    """A stored photo, for the thumbnails under a case and the enlarged view.

    Only ids the upload handed out resolve, so the route never serves another
    file. A photo never changes once stored, so the browser may keep it.

    Returns:
        FileResponse: the image as it was uploaded.

    Raises:
        HTTPException: 404 if no photo is stored under the id.
    """
    try:
        photo = find_photo(photo_id)
    except PhotoError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return FileResponse(
        photo.path,
        media_type=photo.content_type,
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )
