# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)
"""The route the panel uploads an operator's photos to."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request

from jig.pytest_jig.utils.photo_store import PhotoError, save_photo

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
