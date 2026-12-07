# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

from __future__ import annotations

import json
from typing import TYPE_CHECKING

import pytest
from pydantic import ValidationError

from jig.common.config import NamespaceFieldConfig, NamespacesConfig
from jig.jig_panel.namespaces.namespace_store import (
    Namespace,
    NamespaceError,
    NamespaceNotFoundError,
    NamespaceStore,
    NamespacesSnapshot,
)
from jig.jig_panel.stand_file import StandFileError

if TYPE_CHECKING:
    from pathlib import Path


def test_given_no_file_when_read_then_there_is_no_namespace_and_none_is_current(
    tmp_path: Path,
):
    fields = [NamespaceFieldConfig(name="host", label="Host")]

    store = NamespaceStore(tmp_path / "namespaces.json", fields)

    assert store.namespaces() == ()
    assert store.current() is None


def test_given_a_namespace_when_created_then_it_is_stored_trimmed_and_current(
    tmp_path: Path,
):
    fields = [
        NamespaceFieldConfig(name="host", label="Host"),
        NamespaceFieldConfig(name="note", label="Note", required=False),
    ]
    store = NamespaceStore(tmp_path / ".jig" / "namespaces.json", fields)

    created = store.create("  Station-D ", {"host": " 192.0.2.43 "})

    assert created == Namespace(
        id=created.id,
        name="Station-D",
        values={"host": "192.0.2.43", "note": ""},
    )
    assert store.namespaces() == (created,)
    assert store.current() == created
    assert json.loads((tmp_path / ".jig" / "namespaces.json").read_text()) == {
        "current_id": created.id,
        "namespaces": [
            {
                "id": created.id,
                "name": "Station-D",
                "values": {"host": "192.0.2.43", "note": ""},
            },
        ],
    }
    assert sorted(entry.name for entry in (tmp_path / ".jig").iterdir()) == [
        "namespaces.json",
    ]


def test_given_two_namespaces_when_created_then_both_are_kept_and_the_last_is_current(
    tmp_path: Path,
):
    fields = [NamespaceFieldConfig(name="host", label="Host")]
    store = NamespaceStore(tmp_path / "namespaces.json", fields)

    first = store.create("Station-D", {"host": "192.0.2.43"})
    second = store.create("Station-E", {"host": "192.0.2.44"})

    assert store.namespaces() == (first, second)
    assert store.current() == second
    assert first.id != second.id


@pytest.mark.parametrize(
    ("name", "values", "message"),
    [
        ("", {"host": "192.0.2.43"}, "A namespace needs a name"),
        ("   ", {"host": "192.0.2.43"}, "A namespace needs a name"),
        ("Station-D", {"host": "192.0.2.44"}, "already named 'Station-D'"),
        ("Station-E", {}, "Host is required"),
        ("Station-E", {"host": "   "}, "Host is required"),
        (
            "Station-E",
            {"host": "192.0.2.44", "port": "5210", "color": "red"},
            "Not a value of a namespace here: color, port",
        ),
    ],
)
def test_given_a_namespace_that_cannot_be_kept_when_created_then_it_says_which_part(
    tmp_path: Path,
    name: str,
    values: dict[str, str],
    message: str,
):
    fields = [NamespaceFieldConfig(name="host", label="Host")]
    store = NamespaceStore(tmp_path / "namespaces.json", fields)
    existing = store.create("Station-D", {"host": "192.0.2.43"})

    with pytest.raises(NamespaceError, match=message):
        store.create(name, values)

    assert store.namespaces() == (existing,)


def test_given_a_namespace_when_updated_then_its_name_and_values_change_in_place(
    tmp_path: Path,
):
    fields = [NamespaceFieldConfig(name="host", label="Host")]
    store = NamespaceStore(tmp_path / "namespaces.json", fields)
    first = store.create("Station-D", {"host": "192.0.2.43"})
    second = store.create("Station-E", {"host": "192.0.2.44"})

    updated = store.update(first.id, "Station-D2", {"host": "192.0.2.99"})

    assert updated == Namespace(
        id=first.id,
        name="Station-D2",
        values={"host": "192.0.2.99"},
    )
    assert store.namespaces() == (updated, second)
    assert store.current() == second


def test_given_a_namespace_when_updated_under_its_own_name_then_it_is_accepted(
    tmp_path: Path,
):
    fields = [NamespaceFieldConfig(name="host", label="Host")]
    store = NamespaceStore(tmp_path / "namespaces.json", fields)
    first = store.create("Station-D", {"host": "192.0.2.43"})

    updated = store.update(first.id, "Station-D", {"host": "192.0.2.99"})

    assert updated == Namespace(
        id=first.id,
        name="Station-D",
        values={"host": "192.0.2.99"},
    )


def test_given_a_name_taken_by_another_when_updated_then_it_is_refused(
    tmp_path: Path,
):
    fields = [NamespaceFieldConfig(name="host", label="Host")]
    store = NamespaceStore(tmp_path / "namespaces.json", fields)
    first = store.create("Station-D", {"host": "192.0.2.43"})
    second = store.create("Station-E", {"host": "192.0.2.44"})

    with pytest.raises(NamespaceError, match="already named 'Station-D'"):
        store.update(second.id, "Station-D", {"host": "192.0.2.44"})

    assert store.namespaces() == (first, second)


def test_given_two_namespaces_when_snapshot_then_all_and_the_current_come_from_one_read(
    tmp_path: Path,
):
    fields = [NamespaceFieldConfig(name="host", label="Host")]
    store = NamespaceStore(tmp_path / "namespaces.json", fields)
    first = store.create("Station-D", {"host": "192.0.2.43"})
    second = store.create("Station-E", {"host": "192.0.2.44"})

    snapshot = store.snapshot()

    assert snapshot == NamespacesSnapshot(namespaces=(first, second), current=second)


def test_given_no_file_when_snapshot_then_it_is_empty(tmp_path: Path):
    fields = [NamespaceFieldConfig(name="host", label="Host")]
    store = NamespaceStore(tmp_path / "namespaces.json", fields)

    snapshot = store.snapshot()

    assert snapshot == NamespacesSnapshot(namespaces=(), current=None)


def test_given_another_namespace_when_selected_then_it_becomes_current(
    tmp_path: Path,
):
    fields = [NamespaceFieldConfig(name="host", label="Host")]
    store = NamespaceStore(tmp_path / "namespaces.json", fields)
    first = store.create("Station-D", {"host": "192.0.2.43"})
    second = store.create("Station-E", {"host": "192.0.2.44"})

    selected = store.select(first.id)

    assert selected == first
    assert store.current() == first
    assert store.namespaces() == (first, second)


def test_given_the_current_namespace_when_deleted_then_the_first_left_is_current(
    tmp_path: Path,
):
    fields = [NamespaceFieldConfig(name="host", label="Host")]
    store = NamespaceStore(tmp_path / "namespaces.json", fields)
    first = store.create("Station-D", {"host": "192.0.2.43"})
    second = store.create("Station-E", {"host": "192.0.2.44"})
    third = store.create("Station-F", {"host": "192.0.2.45"})

    store.delete(third.id)

    assert store.namespaces() == (first, second)
    assert store.current() == first


def test_given_another_namespace_when_deleted_then_the_current_one_stays(
    tmp_path: Path,
):
    fields = [NamespaceFieldConfig(name="host", label="Host")]
    store = NamespaceStore(tmp_path / "namespaces.json", fields)
    first = store.create("Station-D", {"host": "192.0.2.43"})
    second = store.create("Station-E", {"host": "192.0.2.44"})

    store.delete(first.id)

    assert store.namespaces() == (second,)
    assert store.current() == second


def test_given_the_only_namespace_when_deleted_then_none_is_current(tmp_path: Path):
    fields = [NamespaceFieldConfig(name="host", label="Host")]
    store = NamespaceStore(tmp_path / "namespaces.json", fields)
    only = store.create("Station-D", {"host": "192.0.2.43"})

    store.delete(only.id)

    assert store.namespaces() == ()
    assert store.current() is None


def test_given_an_unknown_id_when_changed_then_it_is_not_found(tmp_path: Path):
    fields = [NamespaceFieldConfig(name="host", label="Host")]
    store = NamespaceStore(tmp_path / "namespaces.json", fields)
    store.create("Station-D", {"host": "192.0.2.43"})

    with pytest.raises(NamespaceNotFoundError, match="No namespace is stored under x"):
        store.update("x", "Station-E", {"host": "192.0.2.44"})
    with pytest.raises(NamespaceNotFoundError, match="No namespace is stored under x"):
        store.select("x")
    with pytest.raises(NamespaceNotFoundError, match="No namespace is stored under x"):
        store.delete("x")


def test_given_a_namespace_when_handed_to_a_run_then_its_values_are_prefixed():
    namespace = Namespace(
        id="4baef84a-bd00-4a97-b42e-9e8bf15c8836",
        name="Station-D",
        values={"instrument_api_host": "192.0.2.43"},
    )

    start_args = namespace.start_args()

    assert start_args == {
        "namespace.id": "4baef84a-bd00-4a97-b42e-9e8bf15c8836",
        "namespace.name": "Station-D",
        "namespace.instrument_api_host": "192.0.2.43",
    }


@pytest.mark.parametrize(
    ("content", "message"),
    [
        ("{not json", "cannot be read"),
        ("[]", "not a list of namespaces"),
        ('{"namespaces": [{"id": "a", "name": "Station-D"}]}', "not a list of"),
        (
            '{"namespaces": [{"id": "a", "name": "Station-D", "values": {"host": 5}}]}',
            "not a list of namespaces",
        ),
        ('{"namespaces": [], "current_id": 3}', "current_id is not an id"),
    ],
)
def test_given_a_file_the_store_did_not_write_when_read_then_it_is_refused_not_reset(
    tmp_path: Path,
    content: str,
    message: str,
):
    path = tmp_path / "namespaces.json"
    path.write_text(content, encoding="utf-8")
    fields = [NamespaceFieldConfig(name="host", label="Host")]

    with pytest.raises(StandFileError, match=rf"namespaces\.json: {message}"):
        NamespaceStore(path, fields).namespaces()

    assert path.read_text(encoding="utf-8") == content


def test_given_a_file_that_is_not_utf8_when_read_then_it_is_refused_not_reset(
    tmp_path: Path,
):
    path = tmp_path / "namespaces.json"
    content = b'{"namespaces": [], "current_id": "\xe9"}'
    path.write_bytes(content)
    fields = [NamespaceFieldConfig(name="host", label="Host")]

    with pytest.raises(StandFileError, match=r"namespaces\.json: cannot be read"):
        NamespaceStore(path, fields).namespaces()

    assert path.read_bytes() == content


@pytest.mark.parametrize(
    ("fields", "message"),
    [
        ([{"name": "Host", "label": "Host"}], "must be lowercase letters"),
        ([{"name": "api-host", "label": "Host"}], "must be lowercase letters"),
        ([{"name": "name", "label": "Name"}], "cannot be named 'name'"),
        ([{"name": "id", "label": "Id"}], "cannot be named 'id'"),
        (
            [{"name": "host", "label": "Host"}, {"name": "host", "label": "Other"}],
            "Two namespace fields share a name",
        ),
    ],
)
def test_given_namespace_fields_a_project_cannot_declare_when_read_then_refused(
    fields: list[dict[str, str]],
    message: str,
):
    with pytest.raises(ValidationError, match=message):
        NamespacesConfig(enabled=True, fields=fields)
