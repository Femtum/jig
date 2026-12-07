# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)
"""A finished run as a PDF report: who, what and when, then every case.

The first page identifies the run and lists each case with its verdict. Each
module follows, case by case: why it failed, what the operator was told, its
measurements against their limits, its chart and its photos. Data a case
attached is named but not printed; it is in the run's data archive.

The report is in English whatever the panel's language, and set in DejaVu
Sans, which covers Latin, Greek and Cyrillic; a glyph it lacks prints as an
empty box.
"""

from __future__ import annotations

import io
import logging
from collections import Counter
from datetime import datetime
from pathlib import Path
from typing import TYPE_CHECKING

from PIL import Image, ImageOps
from fpdf import FPDF, FontFace
from fpdf.enums import (
    Align,
    MethodReturnValue,
    TableBordersLayout,
    TableCellFillMode,
    XPos,
    YPos,
)
from fpdf.errors import FPDFException

from jig.jig_panel.run_export.pdf_chart import (
    FONT_FAMILY,
    Box,
    Color,
    draw_chart,
    on_one_line,
)
from jig.jig_panel.run_export.run_times import duration_seconds, stand_time
from jig.pytest_jig.utils.const import ComparisonOperation, TestStatus

if TYPE_CHECKING:
    from collections.abc import Mapping, Sequence

    from jig.jig_panel.run_export.run_archive import PhotoFinder
    from jig.pytest_jig.db.schema.v1 import (
        CaseRunStore,
        ModuleRunStore,
        NumericMeasurement,
        ResultRunStore,
        StringMeasurement,
    )

# Embedding a font logs every table of it at INFO, a screen per report.
logging.getLogger("fontTools.subset").setLevel(logging.WARNING)

FONT_DIRECTORY = Path(__file__).parent / "fonts"
REGULAR_FONT = FONT_DIRECTORY / "DejaVuSans.ttf"
BOLD_FONT = FONT_DIRECTORY / "DejaVuSans-Bold.ttf"

TEXT: Color = (15, 23, 42)
MUTED: Color = (100, 116, 139)
RULE: Color = (226, 232, 240)
TABLE_HEADING_FILL: Color = (241, 245, 249)
FAILURE_FILL: Color = (254, 242, 242)
WHITE: Color = (255, 255, 255)
NEUTRAL_STATUS: Color = (100, 116, 139)
STATUS_COLORS: dict[TestStatus, Color] = {
    TestStatus.PASSED: (22, 128, 60),
    TestStatus.FAILED: (185, 28, 28),
    TestStatus.ERROR: (185, 28, 28),
    TestStatus.STOPPED: (180, 83, 9),
}

PAGE_MARGIN = 15.0
BOTTOM_MARGIN = 16.0
PAGE_COUNT_ALIAS = "{nb}"
LABEL_WIDTH = 42.0
LABEL_GAP = 2.0
STATUS_WIDTH = 46.0
# Room kept under a title, so it is never the last thing on a page.
AFTER_TITLE = 8.0
CHART_WIDTH = 150.0
CHART_HEIGHT = 78.0
PHOTOS_PER_ROW = 3
PHOTO_GAP = 3.0
PHOTO_HEIGHT = 44.0
PHOTO_CAPTION_HEIGHT = 5.0
# Enough for a sharp print at the size of a photo on the page.
PHOTO_PIXELS = 900
PHOTO_JPEG_QUALITY = 85
SHA256_SHOWN = 12
# A failure can quote a whole traceback; the archive keeps it in full.
MAX_FAILURE_CHARACTERS = 1500

SUMMARY_COLUMNS = (10, 52, 76, 22, 20)
MEASUREMENT_COLUMNS = (68, 34, 18, 40, 20)

TIME_FORMAT = "%Y-%m-%d %H:%M:%S %Z"
SHORT_TIME_FORMAT = "%Y-%m-%d %H:%M %Z"
SECONDS_PER_MINUTE = 60
SECONDS_PER_HOUR = 3600

_SINGLE_LIMITS = {
    ComparisonOperation.EQ: "=",
    ComparisonOperation.NE: "≠",
    ComparisonOperation.GT: ">",
    ComparisonOperation.GE: "≥",
    ComparisonOperation.LT: "<",
    ComparisonOperation.LE: "≤",
}
_INSIDE_LIMITS = {
    ComparisonOperation.GTLT: ("<", "<"),
    ComparisonOperation.GELE: ("≤", "≤"),
    ComparisonOperation.GELT: ("≤", "<"),
    ComparisonOperation.GTLE: ("<", "≤"),
}
_OUTSIDE_LIMITS = {
    ComparisonOperation.LTGT: ("<", ">"),
    ComparisonOperation.LEGE: ("≤", "≥"),
    ComparisonOperation.LEGT: ("≤", ">"),
    ComparisonOperation.LTGE: ("<", "≥"),
}


def build_run_pdf(
    report: ResultRunStore,
    find_photo_file: PhotoFinder,
    generated_at: datetime,
) -> bytes:
    """Build the PDF report of a finished run.

    Args:
        report (ResultRunStore): the run.
        find_photo_file (PhotoFinder): resolves a photo id to its stored file.
        generated_at (datetime): when the report is made, printed in its
            footer and recorded as the document's creation date.

    Returns:
        bytes: the PDF document.
    """
    pdf = _ReportPdf(
        running_title=report.name,
        footer_note=f"Run {report.id} · report generated "
        f"{generated_at.strftime(TIME_FORMAT).strip()}",
    )
    pdf.set_title(report.name)
    pdf.set_creation_date(generated_at)
    pdf.add_page()
    writer = _ReportWriter(pdf, report, find_photo_file)
    writer.write_identity()
    writer.write_summary()
    for order, module in enumerate(report.modules.values(), start=1):
        writer.write_module(order, module)
    return bytes(pdf.output())


def duration_text(seconds: int | None) -> str:
    """A duration as a person reads it: `42 s`, `4 min 05 s`, `1 h 02 min`."""
    if seconds is None:
        return ""
    if seconds < SECONDS_PER_MINUTE:
        return f"{seconds} s"
    if seconds < SECONDS_PER_HOUR:
        return (
            f"{seconds // SECONDS_PER_MINUTE} min {seconds % SECONDS_PER_MINUTE:02d} s"
        )
    minutes = seconds % SECONDS_PER_HOUR // SECONDS_PER_MINUTE
    return f"{seconds // SECONDS_PER_HOUR} h {minutes:02d} min"


def value_text(value: object) -> str:
    """A measured value or a limit, without the noise of a float's last digits."""
    if value is None:
        return ""
    if isinstance(value, float):
        return f"{value:.6g}"
    return str(value)


def limit_text(measurement: NumericMeasurement | StringMeasurement) -> str:
    """The limit a measurement was held to, as an inequality; empty if none."""
    operation = measurement.operation
    if operation is None:
        return ""
    if operation in _SINGLE_LIMITS:
        return f"{_SINGLE_LIMITS[operation]} {value_text(measurement.comparison_value)}"
    lower = value_text(getattr(measurement, "lower_limit", None))
    upper = value_text(getattr(measurement, "upper_limit", None))
    if operation in _INSIDE_LIMITS:
        below, above = _INSIDE_LIMITS[operation]
        return f"{lower} {below} x {above} {upper}"
    below, above = _OUTSIDE_LIMITS[operation]
    return f"x {below} {lower} or x {above} {upper}"


def status_color(status: TestStatus) -> Color:
    """The colour a status is printed in."""
    return STATUS_COLORS.get(status, NEUTRAL_STATUS)


class _ReportPdf(FPDF):
    """An A4 document in the report font, with a running title and a footer."""

    def __init__(self, running_title: str, footer_note: str) -> None:
        super().__init__(format="A4")
        self._running_title = running_title
        self._footer_note = footer_note
        self.set_margins(PAGE_MARGIN, PAGE_MARGIN, PAGE_MARGIN)
        self.set_auto_page_break(auto=True, margin=BOTTOM_MARGIN)
        self.add_font(FONT_FAMILY, style="", fname=str(REGULAR_FONT))
        self.add_font(FONT_FAMILY, style="B", fname=str(BOLD_FONT))
        # A phone photo is far larger than its print size on the page.
        self.oversized_images = "DOWNSCALE"

    def header(self) -> None:
        # fpdf2 swaps the alias for the page count in any text printed while
        # it is set, a failure text included: a footer sets it, a header ends it.
        self.alias_nb_pages(None)
        if self.page_no() == 1:
            return
        self.set_font(FONT_FAMILY, "", 7)
        self.set_text_color(*MUTED)
        self.cell(
            0,
            4,
            on_one_line(self._running_title, self.epw, self.get_string_width),
            new_x=XPos.LMARGIN,
            new_y=YPos.NEXT,
        )
        self.ln(3)

    def footer(self) -> None:
        self.set_y(-11)
        self.set_font(FONT_FAMILY, "", 7)
        self.set_text_color(*MUTED)
        self.cell(self.epw * 0.75, 4, self._footer_note)
        self.alias_nb_pages(PAGE_COUNT_ALIAS)
        self.cell(0, 4, f"Page {self.page_no()} / {PAGE_COUNT_ALIAS}", align="R")


class _ReportWriter:
    def __init__(
        self,
        pdf: FPDF,
        report: ResultRunStore,
        find_photo_file: PhotoFinder,
    ) -> None:
        self._pdf = pdf
        self._report = report
        self._find_photo_file = find_photo_file

    def write_identity(self) -> None:
        report, pdf = self._report, self._pdf
        self._status_pill(report.status)
        self._font(16, is_bold=True)
        pdf.multi_cell(
            pdf.epw - STATUS_WIDTH,
            8,
            report.name,
            align=Align.L,
            new_x=XPos.LMARGIN,
            new_y=YPos.NEXT,
        )
        pdf.ln(2)
        zone = report.test_stand.timezone
        self._labelled_rows(
            {
                "Started": _time_text(report.start_time, zone),
                "Finished": _time_text(report.stop_time, zone),
                "Duration": duration_text(
                    duration_seconds(report.start_time, report.stop_time),
                ),
                "Operator": report.user,
                "Batch serial number": report.batch_serial_number,
                "Error code": report.error_code,
                "Run id": report.id,
            },
        )
        self._labelled_group(
            "Device under test",
            {
                "Serial number": report.dut.serial_number,
                "Part number": report.dut.part_number,
                "Name": report.dut.name,
                "Type": report.dut.type,
                "Revision": report.dut.revision,
                **report.dut.info,
            },
        )
        self._labelled_group(
            "Test stand",
            {
                "Name": report.test_stand.name,
                "Location": report.test_stand.location,
                "Number": report.test_stand.number,
                "Revision": report.test_stand.revision,
                "Hardware id": report.test_stand.hw_id,
                **report.test_stand.info,
            },
        )
        self._labelled_group(
            "Process",
            {
                "Name": report.process.name,
                "Number": report.process.number,
                **report.process.info,
            },
        )

    def write_summary(self) -> None:
        pdf = self._pdf
        cases = [
            (module_order, module, case_order, case)
            for module_order, module in enumerate(self._report.modules.values(), 1)
            for case_order, case in enumerate(module.cases.values(), 1)
        ]
        self._heading("Summary")
        counts = Counter(case.status.value for _, _, _, case in cases)
        self._font(8.5, color=MUTED)
        pdf.cell(
            0,
            5,
            f"{len(cases)} {'case' if len(cases) == 1 else 'cases'}: "
            + ", ".join(f"{count} {status}" for status, count in counts.items()),
            new_x=XPos.LMARGIN,
            new_y=YPos.NEXT,
        )
        pdf.ln(1)
        self._font(8)
        with self._table(SUMMARY_COLUMNS) as table:
            heading = table.row()
            for title in ("#", "Module", "Case", "Status", "Duration"):
                heading.cell(title)
            for module_order, module, case_order, case in cases:
                row = table.row()
                row.cell(f"{module_order}.{case_order}")
                row.cell(module.name)
                row.cell(case.name)
                row.cell(
                    case.status.value,
                    style=FontFace(color=status_color(case.status), emphasis="B"),
                )
                row.cell(
                    duration_text(duration_seconds(case.start_time, case.stop_time)),
                )

    def write_module(self, order: int, module: ModuleRunStore) -> None:
        pdf = self._pdf
        pdf.ln(4)
        self._keep_together(22)
        self._title_and_status(f"{order}. {module.name}", module, size=11.5)
        pdf.set_draw_color(*RULE)
        pdf.set_line_width(0.3)
        pdf.line(pdf.l_margin, pdf.get_y(), pdf.l_margin + pdf.epw, pdf.get_y())
        pdf.ln(1.5)
        for case_order, case in enumerate(module.cases.values(), start=1):
            self._write_case(f"{order}.{case_order}", case)

    def _write_case(self, number: str, case: CaseRunStore) -> None:
        pdf = self._pdf
        self._keep_together(14)
        self._title_and_status(f"{number}  {case.name}", case, size=9.5)
        if case.assertion_msg:
            self._failure(case.assertion_msg)
        for message in (case.msg or {}).values():
            self._font(8.5)
            pdf.multi_cell(
                0,
                4.2,
                _printable(str(message)),
                align=Align.L,
                new_x=XPos.LMARGIN,
                new_y=YPos.NEXT,
            )
            pdf.ln(0.8)
        if case.measurements:
            self._measurements(case.measurements)
        if case.chart is not None:
            self._keep_together(CHART_HEIGHT + 2)
            left = pdf.l_margin + (pdf.epw - CHART_WIDTH) / 2
            top = pdf.get_y() + 1
            draw_chart(pdf, case.chart, Box(left, top, CHART_WIDTH, CHART_HEIGHT))
            pdf.set_y(top + CHART_HEIGHT + 1)
        if case.photos:
            self._photos(case.photos)
        if case.artifact:
            self._font(7.5, color=MUTED)
            pdf.cell(
                0,
                4,
                "Attached data: artifact.json of this case, in the data archive.",
                new_x=XPos.LMARGIN,
                new_y=YPos.NEXT,
            )
        pdf.ln(2)

    def _font(
        self,
        size: float,
        *,
        is_bold: bool = False,
        color: Color = TEXT,
    ) -> None:
        self._pdf.set_font(FONT_FAMILY, "B" if is_bold else "", size)
        self._pdf.set_text_color(*color)

    def _keep_together(self, height: float) -> None:
        if self._pdf.will_page_break(height):
            self._pdf.add_page()

    def _heading(self, text: str) -> None:
        self._pdf.ln(4)
        self._keep_together(16)
        self._font(11.5, is_bold=True)
        self._pdf.cell(0, 7, text, new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    def _status_pill(self, status: TestStatus) -> None:
        pdf = self._pdf
        label = status.value.upper()
        self._font(9, is_bold=True, color=WHITE)
        width = pdf.get_string_width(label) + 8
        left = pdf.l_margin + pdf.epw - width
        top = pdf.get_y() + 0.5
        pdf.set_fill_color(*status_color(status))
        pdf.rect(left, top, width, 7, style="F", round_corners=True, corner_radius=1.5)
        pdf.set_xy(left, top)
        pdf.cell(width, 7, label, align="C")
        pdf.set_xy(pdf.l_margin, top - 0.5)

    def _title_and_status(
        self,
        title: str,
        item: ModuleRunStore | CaseRunStore,
        *,
        size: float,
    ) -> None:
        pdf = self._pdf
        self._font(size, is_bold=True)
        # The status is placed beside the first line of the title once it is
        # written, so a title broken over two pages would send it to the
        # wrong one: the whole title is kept on a page.
        title_height = pdf.multi_cell(
            pdf.epw - STATUS_WIDTH,
            size * 0.5,
            title,
            align=Align.L,
            dry_run=True,
            output=MethodReturnValue.HEIGHT,
        )
        self._keep_together(title_height + AFTER_TITLE)
        top = pdf.get_y()
        self._font(size, is_bold=True)
        pdf.multi_cell(
            pdf.epw - STATUS_WIDTH,
            size * 0.5,
            title,
            align=Align.L,
            new_x=XPos.LMARGIN,
            new_y=YPos.NEXT,
        )
        bottom = pdf.get_y()
        duration = duration_text(duration_seconds(item.start_time, item.stop_time))
        pdf.set_xy(pdf.l_margin + pdf.epw - STATUS_WIDTH, top)
        self._font(7.5, color=MUTED)
        pdf.cell(STATUS_WIDTH - 20, size * 0.5, duration, align="R")
        self._font(8, is_bold=True, color=status_color(item.status))
        pdf.cell(20, size * 0.5, item.status.value, align="R")
        pdf.set_xy(pdf.l_margin, bottom + 0.8)

    def _labelled_group(self, title: str, rows: Mapping[str, object]) -> None:
        if all(value in (None, "") for value in rows.values()):
            return
        self._pdf.ln(2)
        self._font(9, is_bold=True)
        self._pdf.cell(0, 5.5, title, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        self._labelled_rows(rows)

    def _labelled_rows(self, rows: Mapping[str, object]) -> None:
        pdf = self._pdf
        for label, value in rows.items():
            if value in (None, ""):
                continue
            self._font(8.5, color=MUTED)
            pdf.cell(
                LABEL_WIDTH,
                4.8,
                on_one_line(str(label), LABEL_WIDTH - LABEL_GAP, pdf.get_string_width),
            )
            self._font(8.5)
            pdf.multi_cell(
                0,
                4.8,
                str(value),
                align=Align.L,
                new_x=XPos.LMARGIN,
                new_y=YPos.NEXT,
            )

    def _table(self, columns: Sequence[int]):  # noqa: ANN202
        self._pdf.set_draw_color(*RULE)
        self._pdf.set_line_width(0.2)
        return self._pdf.table(
            col_widths=tuple(columns),
            line_height=4.6,
            text_align="LEFT",
            borders_layout=TableBordersLayout.HORIZONTAL_LINES,
            cell_fill_color=WHITE,
            cell_fill_mode=TableCellFillMode.ALL,
            headings_style=FontFace(
                emphasis="B",
                color=MUTED,
                fill_color=TABLE_HEADING_FILL,
            ),
            padding=0.8,
        )

    def _failure(self, message: str) -> None:
        pdf = self._pdf
        shown = _printable(message)
        if len(shown) > MAX_FAILURE_CHARACTERS:
            shown = (
                shown[:MAX_FAILURE_CHARACTERS].rstrip()
                + " … (in full in the data archive)"
            )
        self._font(7.5, color=status_color(TestStatus.FAILED))
        pdf.set_fill_color(*FAILURE_FILL)
        pdf.multi_cell(
            0,
            3.8,
            shown,
            align=Align.L,
            fill=True,
            padding=1.5,
            new_x=XPos.LMARGIN,
            new_y=YPos.NEXT,
        )
        pdf.ln(1)

    def _measurements(
        self,
        measurements: Sequence[NumericMeasurement | StringMeasurement],
    ) -> None:
        self._font(8)
        with self._table(MEASUREMENT_COLUMNS) as table:
            heading = table.row()
            for title in ("Measurement", "Value", "Unit", "Limit", "Result"):
                heading.cell(title)
            for measurement in measurements:
                row = table.row()
                row.cell(measurement.name or "")
                row.cell(value_text(measurement.value))
                row.cell(getattr(measurement, "unit", None) or "")
                row.cell(limit_text(measurement))
                self._result_cell(row, measurement.result)
        self._pdf.ln(1.5)

    def _result_cell(self, row, result: bool | None) -> None:  # noqa: ANN001
        if result is None:
            row.cell("")
            return
        status = TestStatus.PASSED if result else TestStatus.FAILED
        row.cell(
            status.value,
            style=FontFace(color=status_color(status), emphasis="B"),
        )

    def _photos(self, photos: Sequence[Mapping[str, object]]) -> None:
        pdf = self._pdf
        width = (pdf.epw - PHOTO_GAP * (PHOTOS_PER_ROW - 1)) / PHOTOS_PER_ROW
        for start in range(0, len(photos), PHOTOS_PER_ROW):
            self._keep_together(PHOTO_HEIGHT + PHOTO_CAPTION_HEIGHT + 1)
            top = pdf.get_y() + 1
            for column, photo in enumerate(photos[start : start + PHOTOS_PER_ROW]):
                left = pdf.l_margin + column * (width + PHOTO_GAP)
                self._photo(photo, Box(left, top, width, PHOTO_HEIGHT))
            pdf.set_y(top + PHOTO_HEIGHT + PHOTO_CAPTION_HEIGHT)

    def _photo(self, photo: Mapping[str, object], box: Box) -> None:
        pdf = self._pdf
        photo_id = str(photo.get("id", ""))
        source = self._find_photo_file(photo_id) if photo_id else None
        problem = "Photo no longer stored" if source is None else None
        if source is not None:
            try:
                pdf.image(
                    _print_sized(source),
                    x=box.x,
                    y=box.y,
                    w=box.width,
                    h=box.height,
                    keep_aspect_ratio=True,
                )
            # Pillow refuses a picture of several hundred megapixels with an
            # error that is none of the usual ones for an unreadable file.
            except (
                OSError,
                ValueError,
                FPDFException,
                Image.DecompressionBombError,
            ):
                problem = f"{source.suffix or 'This'} photo cannot be printed"
        if problem:
            pdf.set_draw_color(*RULE)
            pdf.rect(box.x, box.y, box.width, box.height)
            self._font(7, color=MUTED)
            pdf.set_xy(box.x, box.y + box.height / 2 - 2)
            pdf.cell(box.width, 4, problem, align="C")
        self._font(6, color=MUTED)
        pdf.set_xy(box.x, box.y + box.height + 0.5)
        pdf.cell(
            box.width,
            3.5,
            _photo_caption(photo, self._report.test_stand.timezone),
            align="C",
        )


def _printable(text: str) -> str:
    # The report font has no glyph for a tab.
    return text.expandtabs(4)


def _time_text(epoch_seconds: int | None, timezone_name: str | None) -> str:
    moment = stand_time(epoch_seconds, timezone_name)
    return moment.strftime(TIME_FORMAT).strip() if moment else ""


def _print_sized(source: Path) -> io.BytesIO:
    """A photo turned upright and shrunk to its print size, as a JPEG."""
    with Image.open(source) as photo:
        # A phone stores a portrait photo sideways, with a flag to turn it.
        upright = ImageOps.exif_transpose(photo).convert("RGB")
    upright.thumbnail((PHOTO_PIXELS, PHOTO_PIXELS))
    printed = io.BytesIO()
    upright.save(printed, format="JPEG", quality=PHOTO_JPEG_QUALITY)
    printed.seek(0)
    return printed


def _photo_caption(photo: Mapping[str, object], timezone_name: str | None) -> str:
    sha256 = str(photo.get("sha256") or "")
    parts = [
        f"sha256 {sha256[:SHA256_SHOWN]}…" if sha256 else "",
        _received_text(str(photo.get("received_at") or ""), timezone_name),
    ]
    return "  ".join(part for part in parts if part)


def _received_text(received_at: str, timezone_name: str | None) -> str:
    try:
        received = datetime.fromisoformat(received_at)
    except ValueError:
        return received_at
    moment = stand_time(int(received.timestamp()), timezone_name)
    return moment.strftime(SHORT_TIME_FORMAT).strip() if moment else received_at
