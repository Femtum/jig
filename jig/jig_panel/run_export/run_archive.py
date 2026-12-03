# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)
"""A stored run as a zip archive: one folder per module and per case, in run order.

    <run name>_<start>/
        report.pdf                the report, when the caller adds it
        run.json                  the run as stored
        summary.csv               one line per case
        measurements.csv          every measurement of the run
        01_<module>/
            01_<case>/
                case.json         the case as stored
                measurements.csv  when the case measured something
                chart.csv         when it drew a chart: series, x, y
                artifact.json     when it attached data
                photos/01_<id>.jpg
        missing_files.txt         photos the run names that are no longer stored

`summary.csv` and `measurements.csv` name each case by its folder, so a line
leads to the files of its case.
"""

from __future__ import annotations

import csv
import io
import json
import re
import shutil
import unicodedata
import zipfile
from dataclasses import dataclass
from typing import IO, TYPE_CHECKING, Any

from jig.jig_panel.run_export.run_times import duration_seconds, stand_time

if TYPE_CHECKING:
    from collections.abc import Callable, Iterable, Iterator, Mapping, Sequence
    from pathlib import Path

    from jig.jig_panel.run_export.stored_run import StoredRun
    from jig.pytest_jig.db.schema.v1 import (
        CaseRunStore,
        Chart,
        ModuleRunStore,
        NumericMeasurement,
        ResultRunStore,
        StringMeasurement,
    )

    #: Resolves the id of a photo to its stored file, None when it is gone.
    PhotoFinder = Callable[[str], Path | None]

RUN_FILE = "run.json"
SUMMARY_FILE = "summary.csv"
MEASUREMENTS_FILE = "measurements.csv"
CASE_FILE = "case.json"
CHART_FILE = "chart.csv"
ARTIFACT_FILE = "artifact.json"
PHOTOS_FOLDER = "photos"
MISSING_FILES_FILE = "missing_files.txt"

SUMMARY_HEADER = (
    "folder",
    "module",
    "case",
    "group",
    "status",
    "started",
    "stopped",
    "duration_s",
    "failure",
)
MEASUREMENTS_HEADER = (
    "folder",
    "module",
    "case",
    "name",
    "value",
    "unit",
    "operation",
    "comparison_value",
    "lower_limit",
    "upper_limit",
    "result",
)
CASE_MEASUREMENTS_HEADER = MEASUREMENTS_HEADER[3:]
CHART_HEADER = ("series", "x", "y")

# With a byte order mark, so a spreadsheet reads the accents of a CSV it opens.
CSV_ENCODING = "utf-8-sig"
MAX_NAME_LENGTH = 60
START_FORMAT = "%Y%m%d-%H%M%S"

# The earliest date a zip entry can carry, for a run that never started.
_NO_DATE = (1980, 1, 1, 0, 0, 0)
_NOT_PORTABLE = re.compile(r"[^0-9A-Za-z.-]+")


@dataclass(frozen=True)
class _CaseEntry:
    folder: str
    module: ModuleRunStore
    case: CaseRunStore
    stored: Mapping[str, Any]


def archive_name(report: ResultRunStore) -> str:
    """The name of a run's archive and of its top folder: what ran, and when."""
    started = stand_time(report.start_time, report.test_stand.timezone)
    moment = started.strftime(START_FORMAT) if started else report.id
    return f"{portable_name(report.name, fallback='run')}_{moment}"


def portable_name(text: str, *, fallback: str) -> str:
    """A name any file system accepts: ASCII letters, digits, dots and hyphens.

    Args:
        text (str): the name as the test plan wrote it.
        fallback (str): what to use when nothing of the name survives.

    Returns:
        str: the name with accents dropped and every other run of characters
            turned into one underscore, cut to `MAX_NAME_LENGTH`.
    """
    ascii_text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    cleaned = _NOT_PORTABLE.sub("_", ascii_text).strip("._-")[:MAX_NAME_LENGTH]
    return cleaned.rstrip("._-") or fallback


def write_run_archive(
    run: StoredRun,
    destination: IO[bytes],
    find_photo_file: PhotoFinder,
    extra_files: Mapping[str, bytes] | None = None,
) -> None:
    """Write a stored run as a zip archive.

    Args:
        run (StoredRun): the run.
        destination (IO[bytes]): where the archive is written.
        find_photo_file (PhotoFinder): resolves a photo id to its stored file.
        extra_files (Mapping[str, bytes] | None): files added at the top of
            the archive, by name.
    """
    report = run.report
    entries = list(_case_entries(run))
    with zipfile.ZipFile(destination, "w", zipfile.ZIP_DEFLATED) as archive:
        writer = _ArchiveWriter(archive, archive_name(report), _entry_date(report))
        for name, content in (extra_files or {}).items():
            writer.write_bytes(name, content)
        writer.write_json(RUN_FILE, run.document)
        writer.write_csv(SUMMARY_FILE, SUMMARY_HEADER, _summary_rows(report, entries))
        writer.write_csv(
            MEASUREMENTS_FILE,
            MEASUREMENTS_HEADER,
            _measurement_rows(entries),
        )
        missing = [
            line
            for entry in entries
            for line in _write_case(writer, entry, find_photo_file)
        ]
        if missing:
            writer.write_text(MISSING_FILES_FILE, "\n".join(missing) + "\n")


class _ArchiveWriter:
    """Writes entries under the archive's top folder, all dated like the run."""

    def __init__(
        self,
        archive: zipfile.ZipFile,
        root: str,
        date_time: tuple[int, int, int, int, int, int],
    ) -> None:
        self._archive = archive
        self._root = root
        self._date_time = date_time

    def write_bytes(self, name: str, content: bytes) -> None:
        self._archive.writestr(self._entry(name), content, zipfile.ZIP_DEFLATED)

    def write_text(self, name: str, text: str) -> None:
        self.write_bytes(name, text.encode("utf-8"))

    def write_json(self, name: str, value: object) -> None:
        self.write_text(
            name,
            json.dumps(value, indent=2, ensure_ascii=False, default=str) + "\n",
        )

    def write_csv(
        self,
        name: str,
        header: Sequence[str],
        rows: Iterable[Sequence[object]],
    ) -> None:
        text = io.StringIO(newline="")
        table = csv.writer(text)
        table.writerow(header)
        table.writerows(rows)
        self.write_bytes(name, text.getvalue().encode(CSV_ENCODING))

    def copy_file(self, name: str, source: Path) -> None:
        # Stored, not deflated: a photo is already compressed.
        entry = self._entry(name)
        entry.compress_type = zipfile.ZIP_STORED
        with source.open("rb") as content, self._archive.open(entry, "w") as target:
            shutil.copyfileobj(content, target)

    def _entry(self, name: str) -> zipfile.ZipInfo:
        return zipfile.ZipInfo(f"{self._root}/{name}", date_time=self._date_time)


def _entry_date(report: ResultRunStore) -> tuple[int, int, int, int, int, int]:
    ended = stand_time(
        report.stop_time or report.start_time,
        report.test_stand.timezone,
    )
    if ended is None or ended.year < _NO_DATE[0]:
        return _NO_DATE
    return (
        ended.year,
        ended.month,
        ended.day,
        ended.hour,
        ended.minute,
        ended.second,
    )


def _case_entries(run: StoredRun) -> Iterator[_CaseEntry]:
    stored_modules = run.document.get("modules", {})
    for module_order, (module_id, module) in enumerate(
        run.report.modules.items(),
        start=1,
    ):
        module_folder = _numbered(module_order, module.name, fallback=module_id)
        stored_cases = stored_modules.get(module_id, {}).get("cases", {})
        for case_order, (case_id, case) in enumerate(module.cases.items(), start=1):
            yield _CaseEntry(
                folder=f"{module_folder}/"
                f"{_numbered(case_order, case.name, fallback=case_id)}",
                module=module,
                case=case,
                stored=stored_cases.get(case_id, {}),
            )


def _numbered(order: int, name: str, *, fallback: str) -> str:
    identifier = portable_name(fallback, fallback="item")
    return f"{order:02d}_{portable_name(name, fallback=identifier)}"


def _summary_rows(
    report: ResultRunStore,
    entries: Iterable[_CaseEntry],
) -> Iterator[Sequence[object]]:
    zone = report.test_stand.timezone
    for entry in entries:
        case = entry.case
        yield (
            entry.folder,
            entry.module.name,
            case.name,
            case.group.value,
            case.status.value,
            _iso(case.start_time, zone),
            _iso(case.stop_time, zone),
            _blank(duration_seconds(case.start_time, case.stop_time)),
            case.assertion_msg or "",
        )


def _measurement_rows(entries: Iterable[_CaseEntry]) -> Iterator[Sequence[object]]:
    for entry in entries:
        for measurement in entry.case.measurements:
            yield (
                entry.folder,
                entry.module.name,
                entry.case.name,
                *_measurement_cells(measurement),
            )


def _measurement_cells(
    measurement: NumericMeasurement | StringMeasurement,
) -> Sequence[object]:
    return (
        measurement.name or "",
        measurement.value,
        _blank(getattr(measurement, "unit", None)),
        measurement.operation.value if measurement.operation else "",
        _blank(measurement.comparison_value),
        _blank(getattr(measurement, "lower_limit", None)),
        _blank(getattr(measurement, "upper_limit", None)),
        _verdict(measurement.result),
    )


def _chart_rows(chart: Chart) -> Iterator[Sequence[object]]:
    for index, (x_values, y_values) in enumerate(zip(chart.x_data, chart.y_data)):
        named = index < len(chart.marker_name) and chart.marker_name[index]
        series = named or f"series {index + 1}"
        for x_value, y_value in zip(x_values, y_values):
            yield (series, _blank(x_value), _blank(y_value))


def _write_case(
    writer: _ArchiveWriter,
    entry: _CaseEntry,
    find_photo_file: PhotoFinder,
) -> list[str]:
    """Write the files of one case; the photos it names that are not stored."""
    case = entry.case
    writer.write_json(f"{entry.folder}/{CASE_FILE}", entry.stored)
    if case.measurements:
        writer.write_csv(
            f"{entry.folder}/{MEASUREMENTS_FILE}",
            CASE_MEASUREMENTS_HEADER,
            (_measurement_cells(measurement) for measurement in case.measurements),
        )
    if case.chart is not None:
        writer.write_csv(
            f"{entry.folder}/{CHART_FILE}",
            CHART_HEADER,
            _chart_rows(case.chart),
        )
    if case.artifact:
        writer.write_json(f"{entry.folder}/{ARTIFACT_FILE}", case.artifact)
    missing = []
    for order, photo in enumerate(case.photos, start=1):
        photo_id = str(photo.get("id", ""))
        source = find_photo_file(photo_id) if photo_id else None
        if source is None:
            missing.append(f"{entry.folder}/{PHOTOS_FOLDER}: photo {photo_id or order}")
            continue
        writer.copy_file(
            f"{entry.folder}/{PHOTOS_FOLDER}/{order:02d}_{photo_id}{source.suffix}",
            source,
        )
    return missing


def _iso(epoch_seconds: int | None, timezone_name: str | None) -> str:
    moment = stand_time(epoch_seconds, timezone_name)
    return moment.isoformat() if moment else ""


def _blank(value: object) -> object:
    return "" if value is None else value


def _verdict(result: bool | None) -> str:
    if result is None:
        return ""
    return "passed" if result else "failed"
