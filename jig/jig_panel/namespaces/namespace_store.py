# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)
"""Namespaces: named sets of values kept on the stand, one of them current.

A test project declares in `jig.toml` which values a namespace holds, for
instance the address of the machine under test. The operator creates
namespaces in the panel and picks one; its values are handed to every run as
start arguments. They live in one JSON file of the stand
(`jig.jig_panel.stand_file`).
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import TYPE_CHECKING
from uuid import uuid4

from jig.jig_panel.stand_file import (
    StandFileError,
    read_json,
    stand_file_lock,
    write_json,
)

if TYPE_CHECKING:
    from collections.abc import Mapping, Sequence
    from pathlib import Path

    from jig.common.config import NamespaceFieldConfig

#: Start arguments of a namespace are named `namespace.<key>`.
START_ARG_PREFIX = "namespace."


class NamespaceError(ValueError):
    """A namespace was refused as written; says which part and why."""


class NamespaceNotFoundError(LookupError):
    """No namespace is stored under the id."""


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

    Reading raises `StandFileError` when the file is not the JSON this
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
        with stand_file_lock:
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
        with stand_file_lock:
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
        with stand_file_lock:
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
        with stand_file_lock:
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
        content = read_json(self._path)
        if content is None:
            return (), None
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
            raise StandFileError(msg) from error
        if current_id is not None and not isinstance(current_id, str):
            msg = f"{self._path}: current_id is not an id"
            raise StandFileError(msg)
        return namespaces, current_id

    def _write(self, namespaces: Sequence[Namespace], current_id: str | None) -> None:
        write_json(
            self._path,
            {
                "current_id": current_id,
                "namespaces": [asdict(item) for item in namespaces],
            },
        )


def _text(value: object) -> str:
    if not isinstance(value, str):
        msg = f"{value!r} is not text"
        raise TypeError(msg)
    return value
