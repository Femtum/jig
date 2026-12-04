# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

from __future__ import annotations

import json
from typing import TYPE_CHECKING

import pytest
from pydantic import ValidationError

from jig.common.config import NamespaceFieldConfig, NamespacesConfig
from jig.jig_panel.namespaces.field_options import (
    FieldOption,
    FieldOptionsError,
    ModuleRun,
    list_field_options,
    project_module_runner,
)

if TYPE_CHECKING:
    from pathlib import Path


class RecordingRunner:
    """Stands for the project's module: keeps what it was sent, answers as told."""

    def __init__(self, answer: ModuleRun) -> None:
        self._answer = answer
        self.calls: list[tuple[str, object]] = []

    def __call__(self, module: str, request: str) -> ModuleRun:
        """Answer as told, whatever the module."""
        self.calls.append((module, json.loads(request)))
        return self._answer


def test_given_a_module_that_prints_choices_when_listed_then_they_are_given_in_order():
    field = NamespaceFieldConfig(
        name="tenant",
        label="Tenant",
        options_module="my_project.tenants",
    )
    values = {"datastore_api_host": "192.0.2.43", "tenant": ""}
    run_module = RecordingRunner(
        ModuleRun(
            exit_status=0,
            output=(
                '{"options": [{"value": "0f3c", "label": "Station-D"}, '
                '{"value": "77aa", "label": "Station-E"}]}'
            ),
            errors="",
        ),
    )

    options = list_field_options(field, values, run_module)

    assert options == (
        FieldOption(value="0f3c", label="Station-D"),
        FieldOption(value="77aa", label="Station-E"),
    )
    assert run_module.calls == [
        (
            "my_project.tenants",
            {
                "field": "tenant",
                "values": {"datastore_api_host": "192.0.2.43", "tenant": ""},
            },
        ),
    ]


def test_given_a_module_that_prints_no_choice_when_listed_then_there_is_none():
    field = NamespaceFieldConfig(
        name="tenant",
        label="Tenant",
        options_module="my_project.tenants",
    )
    values = {"datastore_api_host": "192.0.2.43", "tenant": ""}
    run_module = RecordingRunner(
        ModuleRun(exit_status=0, output='{"options": []}', errors=""),
    )

    options = list_field_options(field, values, run_module)

    assert options == ()


@pytest.mark.parametrize(
    ("errors", "message"),
    [
        (
            "Traceback (most recent call last):\n  ...\n"
            "The datastore at 192.0.2.43:5208 does not answer\n\n",
            r"^The datastore at 192\.0\.2\.43:5208 does not answer$",
        ),
        ("", r"^my_project\.tenants ended with status 3$"),
        ("  \n\n", r"^my_project\.tenants ended with status 3$"),
    ],
)
def test_given_a_module_that_fails_when_listed_then_its_last_error_line_is_the_reason(
    errors: str,
    message: str,
):
    field = NamespaceFieldConfig(
        name="tenant",
        label="Tenant",
        options_module="my_project.tenants",
    )
    values = {"datastore_api_host": "192.0.2.43", "tenant": ""}
    run_module = RecordingRunner(ModuleRun(exit_status=3, output="", errors=errors))

    with pytest.raises(FieldOptionsError, match=message):
        list_field_options(field, values, run_module)


@pytest.mark.parametrize(
    "output",
    [
        "",
        "Station-D",
        "[]",
        '{"choices": []}',
        '{"options": "Station-D"}',
        '{"options": [{"value": "0f3c"}]}',
        '{"options": [{"value": 7, "label": "Station-D"}]}',
        '{"options": ["Station-D"]}',
    ],
)
def test_given_a_module_that_prints_something_else_when_listed_then_it_is_refused(
    output: str,
):
    field = NamespaceFieldConfig(
        name="tenant",
        label="Tenant",
        options_module="my_project.tenants",
    )
    values = {"datastore_api_host": "192.0.2.43", "tenant": ""}
    run_module = RecordingRunner(ModuleRun(exit_status=0, output=output, errors=""))

    with pytest.raises(
        FieldOptionsError,
        match=r"^my_project\.tenants did not print the choices of Tenant as",
    ):
        list_field_options(field, values, run_module)


def test_given_a_module_of_the_tests_directory_when_run_then_it_reads_and_prints(
    tmp_path: Path,
):
    (tmp_path / "echo_choices.py").write_text(
        "import json, sys\n"
        "request = json.load(sys.stdin)\n"
        "host = request['values']['host']\n"
        "option = {'value': host, 'label': request['field']}\n"
        "print(json.dumps({'options': [option]}))\n",
    )
    run_module = project_module_runner(tmp_path)

    run = run_module("echo_choices", '{"field": "tenant", "values": {"host": "été"}}')

    assert run == ModuleRun(
        exit_status=0,
        output='{"options": [{"value": "\\u00e9t\\u00e9", "label": "tenant"}]}\n',
        errors="",
    )


def test_given_a_module_that_exits_with_an_error_when_run_then_its_status_and_words(
    tmp_path: Path,
):
    (tmp_path / "failing_choices.py").write_text(
        "import sys\nsys.exit('The datastore does not answer')\n",
    )
    run_module = project_module_runner(tmp_path)

    run = run_module("failing_choices", '{"field": "tenant", "values": {}}')

    assert run == ModuleRun(
        exit_status=1,
        output="",
        errors="The datastore does not answer\n",
    )


def test_given_a_module_that_writes_bytes_that_are_not_utf8_when_run_then_replaced(
    tmp_path: Path,
):
    (tmp_path / "latin_choices.py").write_text(
        "import sys\n"
        "sys.stderr.buffer.write(b'Le serveur ne r\\xe9pond pas\\n')\n"
        "sys.exit(2)\n",
    )
    run_module = project_module_runner(tmp_path)

    run = run_module("latin_choices", '{"field": "tenant", "values": {}}')

    assert run == ModuleRun(
        exit_status=2,
        output="",
        errors="Le serveur ne r\ufffdpond pas\n",
    )


def test_given_a_module_that_prints_accents_when_run_then_they_are_read_as_utf8(
    tmp_path: Path,
):
    (tmp_path / "accent_choices.py").write_text(
        "import sys\nprint('été')\nprint('très', file=sys.stderr)\nsys.exit(1)\n",
        encoding="utf-8",
    )
    run_module = project_module_runner(tmp_path)

    run = run_module("accent_choices", '{"field": "tenant", "values": {}}')

    assert run == ModuleRun(exit_status=1, output="été\n", errors="très\n")


@pytest.mark.parametrize(
    ("fields", "message"),
    [
        (
            [{"name": "tenant", "label": "Tenant", "options_module": "-c"}],
            "options_module must be a Python module",
        ),
        (
            [{"name": "tenant", "label": "Tenant", "options_module": "a.b; rm"}],
            "options_module must be a Python module",
        ),
        (
            [{"name": "tenant", "label": "Tenant", "options_module": "pkg/mod.py"}],
            "options_module must be a Python module",
        ),
        (
            [{"name": "tenant", "label": "Tenant", "options_depend_on": ["host"]}],
            "has options_depend_on but no options_module",
        ),
        (
            [
                {
                    "name": "tenant",
                    "label": "Tenant",
                    "options_module": "my_project.tenants",
                    "options_depend_on": ["host"],
                },
            ],
            "depend on 'host', which is not another field",
        ),
        (
            [
                {
                    "name": "tenant",
                    "label": "Tenant",
                    "options_module": "my_project.tenants",
                    "options_depend_on": ["tenant"],
                },
            ],
            "depend on 'tenant', which is not another field",
        ),
        (
            [
                {
                    "name": "region",
                    "label": "Region",
                    "options_module": "my_project.regions",
                    "options_depend_on": ["tenant"],
                },
                {
                    "name": "tenant",
                    "label": "Tenant",
                    "options_module": "my_project.tenants",
                    "options_depend_on": ["region"],
                },
            ],
            "The choices of namespace field 'region' depend, through other "
            "fields, on 'region' itself",
        ),
        (
            [
                {
                    "name": "a",
                    "label": "A",
                    "options_module": "my_project.a",
                    "options_depend_on": ["b"],
                },
                {
                    "name": "b",
                    "label": "B",
                    "options_module": "my_project.b",
                    "options_depend_on": ["c"],
                },
                {
                    "name": "c",
                    "label": "C",
                    "options_module": "my_project.c",
                    "options_depend_on": ["a"],
                },
            ],
            "The choices of namespace field 'a' depend, through other "
            "fields, on 'a' itself",
        ),
    ],
)
def test_given_choices_a_project_cannot_declare_when_read_then_refused(
    fields: list[dict],
    message: str,
):
    with pytest.raises(ValidationError, match=message):
        NamespacesConfig(enabled=True, fields=fields)


def test_given_choices_that_depend_on_another_field_when_read_then_accepted():
    fields = [
        {"name": "host", "label": "Host"},
        {
            "name": "tenant",
            "label": "Tenant",
            "options_module": "my_project.tenants",
            "options_depend_on": ["host"],
        },
    ]

    config = NamespacesConfig(enabled=True, fields=fields)

    assert config.fields[1].options_module == "my_project.tenants"
    assert config.fields[1].options_depend_on == ["host"]


def test_given_choices_that_depend_on_each_other_in_a_chain_when_read_then_accepted():
    fields = [
        {"name": "host", "label": "Host"},
        {
            "name": "tenant",
            "label": "Tenant",
            "options_module": "my_project.tenants",
            "options_depend_on": ["host"],
        },
        {
            "name": "bench",
            "label": "Bench",
            "options_module": "my_project.benches",
            "options_depend_on": ["host", "tenant"],
        },
    ]

    config = NamespacesConfig(enabled=True, fields=fields)

    assert [field.options_depend_on for field in config.fields] == [
        [],
        ["host"],
        ["host", "tenant"],
    ]
