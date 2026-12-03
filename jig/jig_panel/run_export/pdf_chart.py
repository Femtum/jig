# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)
"""A case's chart drawn into a PDF with lines and dots, from its stored data.

The panel draws charts with Plotly, in the browser. A report built on the
server has no browser, so the chart is drawn again here, plainly: axes with
round ticks, one colour per series, lines and markers as the series asks, a
legend underneath. Hover texts and the colour bar of the panel have no
equivalent on paper; a series coloured by value says so in the legend. A
dash-dot line prints dashed: the PDF library draws one dash and one gap. The
legend holds six lines at most, then counts the series it does not list, so
that it never takes the room of the plot. On a line drawn without markers,
a reading alone between two gaps, which no line passes through, prints as a
dot.
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass
from typing import TYPE_CHECKING

from jig.pytest_jig.utils.const import ChartType, LineDash, MarkerSymbol, SeriesMode

if TYPE_CHECKING:
    from collections.abc import Callable, Iterable, Sequence

    from fpdf import FPDF

    from jig.pytest_jig.db.schema.v1 import Chart, SeriesStyle

Color = tuple[int, int, int]
Point = tuple[float, float]

SERIES_COLORS: tuple[Color, ...] = (
    (31, 119, 180),
    (255, 127, 14),
    (44, 160, 44),
    (214, 39, 40),
    (148, 103, 189),
    (140, 86, 75),
    (227, 119, 194),
    (127, 127, 127),
    (188, 189, 34),
    (23, 190, 207),
)
# Low to high, for a series coloured by a value per point.
VALUE_SCALE: tuple[Color, ...] = ((68, 1, 84), (33, 145, 140), (253, 231, 37))

AXIS_COLOR: Color = (100, 116, 139)
GRID_COLOR: Color = (226, 232, 240)
TEXT_COLOR: Color = (51, 65, 85)

FONT_FAMILY = "DejaVu"
TITLE_FONT_SIZE = 9
LABEL_FONT_SIZE = 7
TICK_FONT_SIZE = 6.5

TARGET_TICKS = 5
# How close to a power of ten a value counts as that power: a value computed
# a hair off it must not cost the axis a whole decade.
DECADE_TOLERANCE = 1e-9
RANGE_PADDING = 0.04
# Past this many points the markers of a line would merge into a thick line.
MARKERS_ON_A_LINE_LIMIT = 60
DEFAULT_MARKER_SIZE = 6
MARKER_MM_PER_UNIT = 0.11
LINE_WIDTH_MM = 0.3
LONE_POINT_MM = 0.7
LINE_MM_PER_UNIT = 0.18
DASH_PATTERNS: dict[LineDash, tuple[float, float]] = {
    LineDash.DASH: (1.6, 1.0),
    LineDash.DOT: (0.4, 0.8),
    LineDash.DASHDOT: (1.6, 0.8),
}
OPEN_MARKERS = frozenset(
    {MarkerSymbol.CIRCLE_OPEN, MarkerSymbol.SQUARE_OPEN, MarkerSymbol.DIAMOND_OPEN},
)
SQUARE_MARKERS = frozenset({MarkerSymbol.SQUARE, MarkerSymbol.SQUARE_OPEN})
DIAMOND_MARKERS = frozenset({MarkerSymbol.DIAMOND, MarkerSymbol.DIAMOND_OPEN})
# How far the inner corners of a star sit from its centre, against the outer ones.
STAR_INNER_RATIO = 0.4
LEGEND_SWATCH_WIDTH = 3.2
LEGEND_ENTRY_GAP = 4.8
MAX_LEGEND_ROWS = 6
ELLIPSIS = "\u2026"

LOG_X_TYPES = frozenset({ChartType.LINE_LOG_X, ChartType.LOG_X_Y})
LOG_Y_TYPES = frozenset({ChartType.LINE_LOG_Y, ChartType.LOG_X_Y})

_HEX_COLOR = re.compile(r"^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$")


@dataclass(frozen=True)
class Box:
    """A rectangle on the page, in millimetres from its top-left corner."""

    x: float
    y: float
    width: float
    height: float


@dataclass(frozen=True)
class Axis:
    """The range an axis shows, and where a value falls along it."""

    low: float
    high: float
    is_log: bool = False

    def fraction(self, value: float) -> float | None:
        """Where a value sits from the low end (0) to the high end (1).

        Returns:
            float | None: the fraction, None for a value a logarithmic axis
                cannot place (zero or negative).
        """
        if not self.is_log:
            return (value - self.low) / (self.high - self.low)
        if value <= 0:
            return None
        return (math.log10(value) - math.log10(self.low)) / (
            math.log10(self.high) - math.log10(self.low)
        )

    def ticks(self) -> list[float]:
        """The values labelled along the axis: round numbers, or decades."""
        if not self.is_log:
            return round_ticks(self.low, self.high)
        first = math.ceil(math.log10(self.low) - DECADE_TOLERANCE)
        last = math.floor(math.log10(self.high) + DECADE_TOLERANCE)
        return [10.0**exponent for exponent in range(first, last + 1)]


def axis_for(values: Iterable[float | None], *, is_log: bool = False) -> Axis | None:
    """The axis that shows every value of a chart along one direction.

    Args:
        values (Iterable[float | None]): the values of every series, gaps
            included.
        is_log (bool): whether the axis is logarithmic.

    Returns:
        Axis | None: a linear axis padded a little past the values, or a
            logarithmic one widened to whole decades; None when there is
            nothing to place on it.
    """
    usable = [
        float(value)
        for value in values
        if value is not None and math.isfinite(value) and (not is_log or value > 0)
    ]
    if not usable:
        return None
    low, high = min(usable), max(usable)
    if is_log:
        first_decade = math.floor(math.log10(low) + DECADE_TOLERANCE)
        last_decade = max(
            math.ceil(math.log10(high) - DECADE_TOLERANCE),
            first_decade + 1,
        )
        return Axis(low=10.0**first_decade, high=10.0**last_decade, is_log=True)
    if low == high:
        margin = abs(low) * 0.5 or 0.5
        return Axis(low=low - margin, high=high + margin)
    margin = (high - low) * RANGE_PADDING
    return Axis(low=low - margin, high=high + margin)


def round_ticks(low: float, high: float, target: int = TARGET_TICKS) -> list[float]:
    """Round values spread over a range, about `target` of them."""
    span = high - low
    if span <= 0:
        return [low]
    raw_step = span / target
    magnitude = 10.0 ** math.floor(math.log10(raw_step))
    step = next(
        factor * magnitude for factor in (1, 2, 5, 10) if factor * magnitude >= raw_step
    )
    first = math.ceil(low / step - 1e-9)
    last = math.floor(high / step + 1e-9)
    return [round(index * step, 12) for index in range(first, last + 1)]


def is_drawable(value: float | None) -> bool:
    """Whether a stored value can be placed: not a gap, not NaN, not infinite."""
    return value is not None and math.isfinite(value)


def line_segments(
    x_values: Sequence[float | None],
    y_values: Sequence[float | None],
) -> list[list[Point]]:
    """The runs of consecutive points of a series.

    A gap ends a run, and so does a value that is not a finite number: a
    measurement can store NaN, which has no place on the page.
    """
    segments: list[list[Point]] = [[]]
    for x_value, y_value in zip(x_values, y_values):
        if is_drawable(x_value) and is_drawable(y_value):
            segments[-1].append((float(x_value), float(y_value)))
        else:
            segments.append([])
    return [segment for segment in segments if segment]


def placed_runs(
    segment: Sequence[Point],
    place: Callable[[Point], Point | None],
) -> list[list[Point]]:
    """The runs of a segment as placed on the page; an unplaceable point ends a run.

    A logarithmic axis cannot place a zero or a negative value. The line stops
    there and starts again after it, as it does at a gap in the data, rather
    than joining the points on either side.

    Args:
        segment (Sequence[Point]): consecutive points of a series.
        place (Callable[[Point], Point | None]): a point's place on the page,
            None when it has none.

    Returns:
        list[list[Point]]: the placed runs, without the empty ones.
    """
    runs: list[list[Point]] = [[]]
    for point in segment:
        placed = place(point)
        if placed is None:
            runs.append([])
        else:
            runs[-1].append(placed)
    return [run for run in runs if run]


def series_color(style: SeriesStyle | None, index: int) -> Color:
    """The colour of a series: the one its style names, or its turn's."""
    named = style.color if style is not None else None
    match = _HEX_COLOR.match(named) if named else None
    if match is None:
        return SERIES_COLORS[index % len(SERIES_COLORS)]
    digits = match.group(1)
    if len(digits) == 3:  # noqa: PLR2004
        digits = "".join(digit * 2 for digit in digits)
    return (int(digits[0:2], 16), int(digits[2:4], 16), int(digits[4:6], 16))


def value_color(value: float, low: float, high: float) -> Color:
    """The colour of a value on the scale from the lowest to the highest."""
    position = 0.5 if high == low else (value - low) / (high - low)
    scaled = min(max(position, 0.0), 1.0) * (len(VALUE_SCALE) - 1)
    lower = min(int(scaled), len(VALUE_SCALE) - 2)
    share = scaled - lower
    start, end = VALUE_SCALE[lower], VALUE_SCALE[lower + 1]
    return (
        round(start[0] + (end[0] - start[0]) * share),
        round(start[1] + (end[1] - start[1]) * share),
        round(start[2] + (end[2] - start[2]) * share),
    )


def value_range(values: Sequence[float]) -> tuple[float, float] | None:
    """The lowest and highest finite value of a colour scale, None without any."""
    finite = [value for value in values if is_drawable(value)]
    return (min(finite), max(finite)) if finite else None


def marker_polygon(
    symbol: MarkerSymbol | None,
    center: Point,
    size: float,
) -> list[Point] | None:
    """The corners of a marker drawn as a polygon, None for one that is not.

    Args:
        symbol (MarkerSymbol | None): the shape the series asks for.
        center (Point): where the marker sits on the page.
        size (float): its width and height.

    Returns:
        list[Point] | None: the corners in drawing order; None for a circle,
            a cross or an x, which are drawn otherwise.
    """
    x, y = center
    half = size / 2
    if symbol in SQUARE_MARKERS:
        return [
            (x - half, y - half),
            (x + half, y - half),
            (x + half, y + half),
            (x - half, y + half),
        ]
    if symbol in DIAMOND_MARKERS:
        return [(x, y - half), (x + half, y), (x, y + half), (x - half, y)]
    if symbol is MarkerSymbol.TRIANGLE_UP:
        return [(x, y - half), (x + half, y + half), (x - half, y + half)]
    if symbol is MarkerSymbol.TRIANGLE_DOWN:
        return [(x - half, y - half), (x + half, y - half), (x, y + half)]
    if symbol is MarkerSymbol.STAR:
        return [
            (
                x
                + (half if index % 2 == 0 else half * STAR_INNER_RATIO)
                * math.sin(index * math.pi / 5),
                y
                - (half if index % 2 == 0 else half * STAR_INNER_RATIO)
                * math.cos(index * math.pi / 5),
            )
            for index in range(10)
        ]
    return None


def legend_rows(widths: Sequence[float], available: float) -> list[list[int]]:
    """Which legend entries share a line, by index, so that none is left out.

    Args:
        widths (Sequence[float]): the width each entry takes, swatch included.
        available (float): the width of the legend.

    Returns:
        list[list[int]]: the entries of each line, in order. An entry wider
            than the legend has a line to itself.
    """
    rows: list[list[int]] = []
    used = 0.0
    for index, width in enumerate(widths):
        if not rows or used + width > available:
            rows.append([])
            used = 0.0
        rows[-1].append(index)
        used += width
    return rows


def printed_legend_rows(
    rows: Sequence[list[int]],
    max_rows: int,
) -> tuple[list[list[int]], int]:
    """The legend lines that are printed, and how many entries are not.

    Args:
        rows (Sequence[list[int]]): the entries of each line of the legend.
        max_rows (int): the lines the legend may take.

    Returns:
        tuple[list[list[int]], int]: the lines kept and the number of entries
            left out. A legend that is too long keeps one line fewer than
            `max_rows`: the last one is left to say how many are not listed.
    """
    if len(rows) <= max_rows:
        return list(rows), 0
    return list(rows[: max_rows - 1]), sum(len(row) for row in rows[max_rows - 1 :])


def on_one_line(text: str, max_width: float, width_of: Callable[[str], float]) -> str:
    """The text as one line of its room: no line break, an ellipsis for the excess."""
    line = " ".join(text.split())
    if width_of(line) <= max_width:
        return line
    kept = line
    while kept and width_of(kept + ELLIPSIS) > max_width:
        kept = kept[:-1]
    return kept.rstrip() + ELLIPSIS


def lone_points(runs: Iterable[list[Point]]) -> list[Point]:
    """The points that stand alone between two gaps: no line passes through them."""
    return [run[0] for run in runs if len(run) == 1]


def draw_chart(pdf: FPDF, chart: Chart, box: Box) -> None:
    """Draw a chart inside a box of the current page.

    Args:
        pdf (FPDF): the document, with the report font already added.
        chart (Chart): the chart as the run stored it.
        box (Box): the room the chart may take, legend and labels included.
    """
    _ChartDrawing(pdf, chart, box).draw()


class _ChartDrawing:
    TITLE_HEIGHT = 6.0
    LEGEND_ROW_HEIGHT = 4.0
    LEGEND_PADDING = 1.0
    X_LABEL_HEIGHT = 9.0
    Y_LABEL_WIDTH = 16.0
    RIGHT_MARGIN = 4.0

    def __init__(self, pdf: FPDF, chart: Chart, box: Box) -> None:
        self._pdf = pdf
        self._chart = chart
        self._box = box
        self._x_axis = axis_for(
            (value for series in chart.x_data for value in series),
            is_log=chart.type in LOG_X_TYPES,
        )
        self._y_axis = axis_for(
            (value for series in chart.y_data for value in series),
            is_log=chart.type in LOG_Y_TYPES,
        )
        legend_width = box.width - self.Y_LABEL_WIDTH - self.RIGHT_MARGIN
        self._text(LABEL_FONT_SIZE)
        self._legend = [
            (
                on_one_line(
                    label,
                    legend_width - LEGEND_SWATCH_WIDTH,
                    pdf.get_string_width,
                ),
                color,
            )
            for label, color in self._legend_entries()
        ]
        self._legend_rows, self._unlisted_series = printed_legend_rows(
            legend_rows(
                [
                    LEGEND_SWATCH_WIDTH + pdf.get_string_width(label) + LEGEND_ENTRY_GAP
                    for label, _ in self._legend
                ],
                legend_width,
            ),
            MAX_LEGEND_ROWS,
        )
        self._plot = self._plot_box()

    def draw(self) -> None:
        self._draw_title()
        if self._x_axis is None or self._y_axis is None:
            self._draw_no_data()
            return
        self._draw_grid_and_ticks(self._x_axis, self._y_axis)
        self._draw_frame_and_labels()
        for index in range(min(len(self._chart.x_data), len(self._chart.y_data))):
            self._draw_series(index)
        self._draw_legend()

    def _plot_box(self) -> Box:
        box = self._box
        room = Box(
            x=box.x + self.Y_LABEL_WIDTH,
            y=box.y + self.TITLE_HEIGHT,
            width=box.width - self.Y_LABEL_WIDTH - self.RIGHT_MARGIN,
            height=box.height
            - self.TITLE_HEIGHT
            - self.X_LABEL_HEIGHT
            - self.LEGEND_PADDING
            - self.LEGEND_ROW_HEIGHT * max(self._legend_line_count(), 1),
        )
        if not self._is_drawn_to_scale():
            return room
        x_span = self._x_axis.high - self._x_axis.low
        y_span = self._y_axis.high - self._y_axis.low
        mm_per_unit = min(room.width / x_span, room.height / y_span)
        width, height = x_span * mm_per_unit, y_span * mm_per_unit
        return Box(
            x=room.x + (room.width - width) / 2,
            y=room.y + (room.height - height) / 2,
            width=width,
            height=height,
        )

    def _is_drawn_to_scale(self) -> bool:
        return (
            self._chart.equal_aspect
            and self._x_axis is not None
            and self._y_axis is not None
            and not self._x_axis.is_log
            and not self._y_axis.is_log
        )

    def _page_point(self, point: Point) -> Point | None:
        x_fraction = self._x_axis.fraction(point[0])
        y_fraction = self._y_axis.fraction(point[1])
        if x_fraction is None or y_fraction is None:
            return None
        return (
            self._plot.x + x_fraction * self._plot.width,
            self._plot.y + (1 - y_fraction) * self._plot.height,
        )

    def _text(self, size: float, *, is_bold: bool = False) -> None:
        self._pdf.set_font(FONT_FAMILY, "B" if is_bold else "", size)
        self._pdf.set_text_color(*TEXT_COLOR)

    def _centered(self, text: str, center_x: float, y: float) -> None:
        self._pdf.text(center_x - self._pdf.get_string_width(text) / 2, y, text)

    def _centered_label(
        self,
        label: str,
        center_x: float,
        y: float,
        max_width: float,
    ) -> None:
        self._centered(
            on_one_line(label, max_width, self._pdf.get_string_width),
            center_x,
            y,
        )

    def _draw_title(self) -> None:
        if not self._chart.title:
            return
        self._text(TITLE_FONT_SIZE, is_bold=True)
        self._centered_label(
            self._chart.title,
            self._box.x + self._box.width / 2,
            self._box.y + 4,
            self._box.width,
        )

    def _draw_no_data(self) -> None:
        self._text(LABEL_FONT_SIZE)
        self._centered(
            "No data",
            self._box.x + self._box.width / 2,
            self._box.y + self._box.height / 2,
        )

    def _draw_grid_and_ticks(self, x_axis: Axis, y_axis: Axis) -> None:
        pdf, plot = self._pdf, self._plot
        pdf.set_draw_color(*GRID_COLOR)
        pdf.set_line_width(0.15)
        self._text(TICK_FONT_SIZE)
        for tick in x_axis.ticks():
            x = plot.x + x_axis.fraction(tick) * plot.width
            pdf.line(x, plot.y, x, plot.y + plot.height)
            self._centered(f"{tick:g}", x, plot.y + plot.height + 3)
        for tick in y_axis.ticks():
            y = plot.y + (1 - y_axis.fraction(tick)) * plot.height
            pdf.line(plot.x, y, plot.x + plot.width, y)
            label = f"{tick:g}"
            pdf.text(plot.x - 1.2 - pdf.get_string_width(label), y + 0.9, label)

    def _draw_frame_and_labels(self) -> None:
        pdf, plot = self._pdf, self._plot
        pdf.set_draw_color(*AXIS_COLOR)
        pdf.set_line_width(0.2)
        pdf.rect(plot.x, plot.y, plot.width, plot.height)
        self._text(LABEL_FONT_SIZE)
        if self._chart.x_label:
            self._centered_label(
                self._chart.x_label,
                plot.x + plot.width / 2,
                plot.y + plot.height + 7,
                plot.width,
            )
        if self._chart.y_label:
            pivot_x = plot.x - self.Y_LABEL_WIDTH + 3
            pivot_y = plot.y + plot.height / 2
            with pdf.rotation(90, pivot_x, pivot_y):
                self._centered_label(
                    self._chart.y_label,
                    pivot_x,
                    pivot_y,
                    plot.height,
                )

    def _style(self, index: int) -> SeriesStyle | None:
        styles = self._chart.series_style
        return styles[index] if index < len(styles) else None

    def _draw_series(self, index: int) -> None:
        style = self._style(index)
        mode = (style.mode if style else None) or SeriesMode.LINES_MARKERS
        segments = line_segments(self._chart.x_data[index], self._chart.y_data[index])
        point_count = sum(len(segment) for segment in segments)
        color = series_color(style, index)
        has_markers = mode is SeriesMode.MARKERS or (
            mode is SeriesMode.LINES_MARKERS and point_count <= MARKERS_ON_A_LINE_LIMIT
        )
        if mode is not SeriesMode.MARKERS:
            self._draw_lines(segments, color, style)
        if has_markers:
            self._draw_markers(index, color, style)
        else:
            self._draw_lone_points(segments, color)

    def _draw_lines(
        self,
        segments: list[list[Point]],
        color: Color,
        style: SeriesStyle | None,
    ) -> None:
        pdf = self._pdf
        pdf.set_draw_color(*color)
        width = style.line_width if style and style.line_width else None
        pdf.set_line_width(width * LINE_MM_PER_UNIT if width else LINE_WIDTH_MM)
        dash = DASH_PATTERNS.get(style.line_dash) if style and style.line_dash else None
        if dash:
            pdf.set_dash_pattern(dash=dash[0], gap=dash[1])
        for segment in segments:
            for run in placed_runs(segment, self._page_point):
                if len(run) > 1:
                    pdf.polyline(run)
        pdf.set_dash_pattern()

    def _draw_lone_points(self, segments: list[list[Point]], color: Color) -> None:
        pdf = self._pdf
        pdf.set_fill_color(*color)
        for segment in segments:
            for x, y in lone_points(placed_runs(segment, self._page_point)):
                pdf.ellipse(
                    x - LONE_POINT_MM / 2,
                    y - LONE_POINT_MM / 2,
                    LONE_POINT_MM,
                    LONE_POINT_MM,
                    style="F",
                )

    def _draw_markers(
        self,
        index: int,
        color: Color,
        style: SeriesStyle | None,
    ) -> None:
        pdf = self._pdf
        size = (style.marker_size if style and style.marker_size else None) or (
            DEFAULT_MARKER_SIZE
        )
        diameter = size * MARKER_MM_PER_UNIT
        symbol = style.marker_symbol if style else None
        values = style.color_values if style and style.color_values else ()
        scale = value_range(values)
        pdf.set_line_width(0.2)
        pairs = zip(self._chart.x_data[index], self._chart.y_data[index])
        for position, (x_value, y_value) in enumerate(pairs):
            if not (is_drawable(x_value) and is_drawable(y_value)):
                continue
            placed = self._page_point((float(x_value), float(y_value)))
            if placed is None:
                continue
            point_color = color
            if scale and position < len(values) and is_drawable(values[position]):
                point_color = value_color(values[position], *scale)
            pdf.set_draw_color(*point_color)
            pdf.set_fill_color(*point_color)
            self._draw_marker(symbol, placed, diameter)

    def _draw_marker(
        self,
        symbol: MarkerSymbol | None,
        center: Point,
        size: float,
    ) -> None:
        pdf = self._pdf
        x, y = center
        half = size / 2
        fill = "D" if symbol in OPEN_MARKERS else "F"
        corners = marker_polygon(symbol, center, size)
        if corners is not None:
            pdf.polygon(corners, style=fill)
        elif symbol is MarkerSymbol.CROSS:
            pdf.line(x - half, y, x + half, y)
            pdf.line(x, y - half, x, y + half)
        elif symbol is MarkerSymbol.X:
            pdf.line(x - half, y - half, x + half, y + half)
            pdf.line(x - half, y + half, x + half, y - half)
        else:
            pdf.ellipse(x - half, y - half, size, size, style=fill)

    def _legend_entries(self) -> list[tuple[str, Color]]:
        entries = []
        for index, name in enumerate(self._chart.marker_name):
            style = self._style(index)
            if not name or (style is not None and not style.show_legend):
                continue
            label = name
            if style and style.color_values:
                scale = style.colorbar_title or "value"
                label = f"{name} (dark to bright: {scale} from low to high)"
            entries.append((label, series_color(style, index)))
        return entries

    def _legend_line_count(self) -> int:
        return len(self._legend_rows) + (1 if self._unlisted_series else 0)

    def _legend_line_y(self, line: int) -> float:
        lines_below = self._legend_line_count() - 1 - line
        return (
            self._box.y + self._box.height - 1.5 - lines_below * self.LEGEND_ROW_HEIGHT
        )

    def _draw_legend(self) -> None:
        pdf = self._pdf
        self._text(LABEL_FONT_SIZE)
        for row_index, row in enumerate(self._legend_rows):
            x = self._box.x + self.Y_LABEL_WIDTH
            y = self._legend_line_y(row_index)
            for entry in row:
                label, color = self._legend[entry]
                pdf.set_fill_color(*color)
                pdf.rect(x, y - 1.9, 2.4, 2.0, style="F")
                pdf.text(x + LEGEND_SWATCH_WIDTH, y, label)
                x += (
                    LEGEND_SWATCH_WIDTH + pdf.get_string_width(label) + LEGEND_ENTRY_GAP
                )
        if self._unlisted_series:
            pdf.text(
                self._box.x + self.Y_LABEL_WIDTH,
                self._legend_line_y(len(self._legend_rows)),
                f"and {self._unlisted_series} more series",
            )
