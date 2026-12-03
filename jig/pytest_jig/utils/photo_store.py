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

import hashlib
import json
import re
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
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
