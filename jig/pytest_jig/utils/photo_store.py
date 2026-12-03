# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)
"""Photos an operator takes as evidence, kept on disk beside the run reports.

The panel uploads each photo as soon as it is taken, before the dialog is
answered, so a dialog answer carries only the ids of its photos. The pytest
process then resolves those ids here. A photo is written once and never
changed: its SHA-256 is taken at upload and stored beside it, so a report that
quotes the hash can later prove the file is the one the operator took.
"""

from __future__ import annotations

import contextlib
import hashlib
import json
import re
import secrets
from dataclasses import asdict, dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import uuid4

from jig.common.config import ConfigManager

PHOTO_DIRECTORY_NAME = "photos"

#: The image types a phone or a desktop browser sends, and the suffix each
#: is stored under.
PHOTO_SUFFIXES: dict[str, str] = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/heic": ".heic",
    "image/heif": ".heif",
}

#: A full-resolution phone photo is a few megabytes; this only stops a mistake.
MAX_PHOTO_BYTES = 50 * 1024 * 1024

_PHOTO_ID = re.compile(r"^[0-9a-f]{32}$")


class PhotoError(ValueError):
    """A photo was refused at upload, or an answer named a photo that is not stored."""


@dataclass(frozen=True)
class Photo:
    """One stored photo, as a report records it."""

    id: str
    path: str
    sha256: str
    bytes: int
    content_type: str
    received_at: str

    def to_dict(self) -> dict:
        """The photo as plain values, ready for a case artifact."""
        return asdict(self)


def photo_directory() -> Path:
    """Where photos are kept: `<storage_path>/storage/photos`, like the JSON stores."""
    config_manager = ConfigManager()
    storage_path = Path(config_manager.config.database.storage_path)
    if not storage_path.is_absolute():
        storage_path = config_manager.tests_path / storage_path
    return storage_path / "storage" / PHOTO_DIRECTORY_NAME


def save_photo(data: bytes, content_type: str, directory: Path | None = None) -> Photo:
    """Store an uploaded photo and the record that proves it.

    Args:
        data (bytes): the file as the browser sent it.
        content_type (str): its MIME type.
        directory (Path | None): where to store it; the configured photo
            directory by default.

    Returns:
        Photo: the stored photo.

    Raises:
        PhotoError: If the photo is empty, too large, or not an image type.
    """
    media_type = content_type.split(";")[0].strip().lower()
    if media_type not in PHOTO_SUFFIXES:
        msg = f"Not a photo: {content_type or 'no content type'}"
        raise PhotoError(msg)
    if not data:
        msg = "The photo is empty"
        raise PhotoError(msg)
    if len(data) > MAX_PHOTO_BYTES:
        msg = f"The photo is larger than {MAX_PHOTO_BYTES // (1024 * 1024)} MB"
        raise PhotoError(msg)

    target = photo_directory() if directory is None else directory
    target.mkdir(parents=True, exist_ok=True)
    photo_id = uuid4().hex
    file_path = target / f"{photo_id}{PHOTO_SUFFIXES[media_type]}"
    file_path.write_bytes(data)
    photo = Photo(
        id=photo_id,
        path=str(file_path),
        sha256=hashlib.sha256(data).hexdigest(),
        bytes=len(data),
        content_type=media_type,
        received_at=datetime.now(timezone.utc).isoformat(timespec="seconds"),
    )
    _record_path(target, photo_id).write_text(json.dumps(photo.to_dict(), indent=2))
    return photo


def find_photo(photo_id: str, directory: Path | None = None) -> Photo:
    """The stored photo an answer refers to.

    Args:
        photo_id (str): the id the upload returned.
        directory (Path | None): where photos are; the configured photo
            directory by default.

    Returns:
        Photo: the photo's record.

    Raises:
        PhotoError: If the id is malformed or no photo is stored under it.
    """
    if not isinstance(photo_id, str) or not _PHOTO_ID.match(photo_id):
        msg = f"Not a photo id: {photo_id!r}"
        raise PhotoError(msg)
    target = photo_directory() if directory is None else directory
    record = _record_path(target, photo_id)
    if not record.is_file():
        msg = f"No photo is stored under {photo_id}"
        raise PhotoError(msg)
    return Photo(**json.loads(record.read_text()))


def _record_path(directory: Path, photo_id: str) -> Path:
    return directory / f"{photo_id}.json"


# --- Capture from another device -------------------------------------------
#
# While a photo dialog is open, a phone can upload to it: the dialog has a
# capture token, shown to the operator as a QR code. A token is open from the
# moment its widget is created until the dialog is answered, and never longer
# than CAPTURE_LIFETIME, so a code photographed or left on screen stops
# working. The photos a phone sends are listed under the token, where the
# dialog on the laptop picks them up.

CAPTURE_DIRECTORY_NAME = "captures"
CAPTURE_LIFETIME = timedelta(hours=4)
_CAPTURE_TOKEN = re.compile(r"^[A-Za-z0-9_-]{16,64}$")


def new_capture_token() -> str:
    """An unguessable token for one photo dialog."""
    return secrets.token_urlsafe(24)


def open_capture(token: str, directory: Path | None = None) -> None:
    """Let devices upload to the dialog the token belongs to."""
    _capture_path(token, directory).write_text(json.dumps({"photo_ids": []}))


def close_capture(token: str, directory: Path | None = None) -> None:
    """Stop accepting uploads for the token; closing twice is harmless."""
    with contextlib.suppress(FileNotFoundError, PhotoError):
        _capture_path(token, directory).unlink()


def is_capture_open(token: str, directory: Path | None = None) -> bool:
    """Whether the token's dialog is still waiting for photos."""
    try:
        path = _capture_path(token, directory)
        age = datetime.now(timezone.utc) - datetime.fromtimestamp(
            path.stat().st_mtime, tz=timezone.utc,
        )
    except (FileNotFoundError, PhotoError):
        return False
    return age <= CAPTURE_LIFETIME


def add_capture_photo(token: str, photo: Photo, directory: Path | None = None) -> None:
    """List a photo a device sent under the token.

    Raises:
        PhotoError: If the token is not open.
    """
    if not is_capture_open(token, directory):
        msg = "This photo request is closed"
        raise PhotoError(msg)
    path = _capture_path(token, directory)
    record = json.loads(path.read_text())
    record["photo_ids"].append(photo.id)
    path.write_text(json.dumps(record))


def capture_photos(token: str, directory: Path | None = None) -> list[Photo]:
    """The photos devices sent under the token, oldest first; none once closed."""
    if not is_capture_open(token, directory):
        return []
    record = json.loads(_capture_path(token, directory).read_text())
    return [find_photo(photo_id, directory) for photo_id in record["photo_ids"]]


def _capture_path(token: str, directory: Path | None) -> Path:
    if not isinstance(token, str) or not _CAPTURE_TOKEN.match(token):
        msg = "Not a capture token"
        raise PhotoError(msg)
    target = (photo_directory() if directory is None else directory) / (
        CAPTURE_DIRECTORY_NAME
    )
    target.mkdir(parents=True, exist_ok=True)
    return target / f"{token}.json"
