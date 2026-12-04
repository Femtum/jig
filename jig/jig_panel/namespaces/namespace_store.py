# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)
"""Namespaces: named sets of values kept on the stand, one of them current.

A test project declares in `jig.toml` which values a namespace holds, for
instance the address of the machine under test. The operator creates
namespaces in the panel and picks one; its values are handed to every run as
start arguments. They live in one JSON file beside the stored runs, on the
stand and not in the test project, so they never reach its repository.
"""

from __future__ import annotations

import json
import threading
from dataclasses import asdict, dataclass
from typing import TYPE_CHECKING
from uuid import uuid4

if TYPE_CHECKING:
    from collections.abc import Mapping, Sequence
    from pathlib import Path

    from jig.common.config import NamespaceFieldConfig

#: Start arguments of a namespace are named `namespace.<key>`.
START_ARG_PREFIX = "namespace."

# The panel serves requests from several threads. A change reads the file,
# edits it and writes it back, which two requests must not interleave; and a
# read must not hold the file open while another request moves a new one over
# it, which Windows refuses. Reentrant, since a change reads under the lock.
_file_lock = threading.RLock()


class NamespaceError(ValueError):
    """A namespace was refused as written; says which part and why."""


class NamespaceNotFoundError(LookupError):
    """No namespace is stored under the id."""


class NamespaceFileError(RuntimeError):
    """The file of namespaces cannot be used as it is; says where and why."""


@dataclass(frozen=True)
class Namespace:
    """A named set of values, one per field the project declared."""

    id: str
    name: str
    values: Mapping[str, str]

    def start_args(self) -> dict[str, str]:
        """The namespace as the start arguments a run receives."""
        return {
            f"{START_ARG_PREFIX}id": self.id,
            f"{START_ARG_PREFIX}name": self.name,
            **{f"{START_ARG_PREFIX}{key}": value for key, value in self.values.items()},
        }


@dataclass(frozen=True)
class NamespacesSnapshot:
    """Every namespace and the current one, as one read of the file found them."""

    namespaces: tuple[Namespace, ...]
    current: Namespace | None


class NamespaceStore:
    """The namespaces of a stand, in one JSON file.

    Reading raises `NamespaceFileError` when the file is not the JSON this
    class writes; it is never reset silently, since it may be the only record
    of an address.

    Args:
        path (Path): the file.
        fields (Sequence[NamespaceFieldConfig]): the values a namespace holds.
    """

    def __init__(self, path: Path, fields: Sequence[NamespaceFieldConfig]) -> None:
        self._path = path
        self._fields = tuple(fields)

    def snapshot(self) -> NamespacesSnapshot:
        """Every namespace and the current one, read together.

        Two separate reads could straddle a change and name a current
        namespace that is not among the namespaces.
        """
        namespaces, current_id = self._read()
        return NamespacesSnapshot(
            namespaces=namespaces,
            current=next(
                (item for item in namespaces if item.id == current_id),
                None,
            ),
        )

    def namespaces(self) -> tuple[Namespace, ...]:
        """Every namespace, in the order they were created."""
        return self.snapshot().namespaces

    def current(self) -> Namespace | None:
        """The namespace runs are started in, None when there is none."""
        return self.snapshot().current

    def create(self, name: str, values: Mapping[str, str]) -> Namespace:
        """Add a namespace and make it the current one.

        Raises:
            NamespaceError: If the name is empty or taken, a required value
                is missing, or a value is not one the project declared.
        """
        with _file_lock:
            namespaces, _ = self._read()
            created = Namespace(
                id=str(uuid4()),
                name=self._checked_name(name, namespaces),
                values=self._checked_values(values),
            )
            self._write((*namespaces, created), created.id)
        return created

    def update(
        self,
        namespace_id: str,
        name: str,
        values: Mapping[str, str],
    ) -> Namespace:
        """Rename a namespace and replace its values.

        Raises:
            NamespaceNotFoundError: If no namespace has the id.
            NamespaceError: If the name is empty or taken by another, a
                required value is missing, or a value is not declared.
        """
        with _file_lock:
            namespaces, current_id = self._read()
            self._require(namespace_id, namespaces)
            others = [item for item in namespaces if item.id != namespace_id]
            updated = Namespace(
                id=namespace_id,
                name=self._checked_name(name, others),
                values=self._checked_values(values),
            )
            self._write(
                tuple(
                    updated if item.id == namespace_id else item for item in namespaces
                ),
                current_id,
            )
        return updated

    def delete(self, namespace_id: str) -> None:
        """Remove a namespace; if it was current, the first one left becomes so.

        Raises:
            NamespaceNotFoundError: If no namespace has the id.
        """
        with _file_lock:
            namespaces, current_id = self._read()
            self._require(namespace_id, namespaces)
            left = tuple(item for item in namespaces if item.id != namespace_id)
            if current_id == namespace_id:
                current_id = left[0].id if left else None
            self._write(left, current_id)

    def select(self, namespace_id: str) -> Namespace:
        """Make a namespace the current one.

        Raises:
            NamespaceNotFoundError: If no namespace has the id.
        """
        with _file_lock:
            namespaces, _ = self._read()
            selected = self._require(namespace_id, namespaces)
            self._write(namespaces, namespace_id)
        return selected

    def _require(
        self,
        namespace_id: str,
        namespaces: Sequence[Namespace],
    ) -> Namespace:
        for item in namespaces:
            if item.id == namespace_id:
                return item
        msg = f"No namespace is stored under {namespace_id}"
        raise NamespaceNotFoundError(msg)

    def _checked_name(self, name: str, others: Sequence[Namespace]) -> str:
        cleaned = name.strip()
        if not cleaned:
            msg = "A namespace needs a name"
            raise NamespaceError(msg)
        if any(other.name == cleaned for other in others):
            msg = f"Another namespace is already named {cleaned!r}"
            raise NamespaceError(msg)
        return cleaned

    def _checked_values(self, values: Mapping[str, str]) -> dict[str, str]:
        declared = {field.name for field in self._fields}
        unknown = sorted(set(values) - declared)
        if unknown:
            msg = f"Not a value of a namespace here: {', '.join(unknown)}"
            raise NamespaceError(msg)
        checked = {}
        for field in self._fields:
            value = str(values.get(field.name, "")).strip()
            if field.required and not value:
                msg = f"{field.label} is required"
                raise NamespaceError(msg)
            checked[field.name] = value
        return checked

    def _read(self) -> tuple[tuple[Namespace, ...], str | None]:
        with _file_lock:
            if not self._path.exists():
                return (), None
            try:
                content = json.loads(self._path.read_text(encoding="utf-8"))
            # ValueError covers both text that is not JSON and bytes that are
            # not UTF-8.
            except (OSError, ValueError) as error:
                msg = f"{self._path}: cannot be read: {error}"
                raise NamespaceFileError(msg) from error
        try:
            namespaces = tuple(
                Namespace(
                    id=_text(entry["id"]),
                    name=_text(entry["name"]),
                    values={
                        _text(key): _text(value)
                        for key, value in entry["values"].items()
                    },
                )
                for entry in content["namespaces"]
            )
            current_id = content.get("current_id")
        except (KeyError, TypeError, AttributeError) as error:
            msg = f"{self._path}: not a list of namespaces ({error!r})"
            raise NamespaceFileError(msg) from error
        if current_id is not None and not isinstance(current_id, str):
            msg = f"{self._path}: current_id is not an id"
            raise NamespaceFileError(msg)
        return namespaces, current_id

    def _write(self, namespaces: Sequence[Namespace], current_id: str | None) -> None:
        content = {
            "current_id": current_id,
            "namespaces": [asdict(item) for item in namespaces],
        }
        self._path.parent.mkdir(parents=True, exist_ok=True)
        # Written beside the file then moved over it, so a crash mid-write
        # cannot leave half a file where the namespaces were.
        draft = self._path.with_suffix(".tmp")
        draft.write_text(
            json.dumps(content, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
        draft.replace(self._path)


def _text(value: object) -> str:
    if not isinstance(value, str):
        msg = f"{value!r} is not text"
        raise TypeError(msg)
    return value
