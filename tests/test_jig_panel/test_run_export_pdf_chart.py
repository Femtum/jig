# Copyright (c) 2026 Everypin
# GNU General Public License v3.0 (see LICENSE or https://www.gnu.org/licenses/gpl-3.0.txt)

from __future__ import annotations

import pytest

from jig.jig_panel.run_export.pdf_chart import (
    Axis,
    axis_for,
    legend_rows,
    line_segments,
    lone_points,
    marker_polygon,
    on_one_line,
    placed_runs,
    printed_legend_rows,
    round_ticks,
    series_color,
    value_color,
    value_range,
)
from jig.pytest_jig.db.schema.v1 import SeriesStyle
from jig.pytest_jig.utils.const import MarkerSymbol


@pytest.mark.parametrize(
    ("low", "high", "expected"),
    [
        (0, 10, [0, 2, 4, 6, 8, 10]),
        (4.092, 4.508, [4.1, 4.2, 4.3, 4.4, 4.5]),
        (-1200, 3300, [-1000, 0, 1000, 2000, 3000]),
        (0.0, 0.003, [0.0, 0.001, 0.002, 0.003]),
        (5, 5, [5]),
    ],
)
def test_given_a_range_when_ticks_are_chosen_then_they_are_round_numbers_inside_it(
    low: float,
    high: float,
    expected: list[float],
):
    assert round_ticks(low, high) == expected


def test_given_values_when_a_linear_axis_is_made_then_it_reaches_a_little_past_them():
    values = [0, 5, None, 10]

    axis = axis_for(values)

    assert axis == Axis(low=-0.4, high=10.4, is_log=False)


def test_given_one_value_when_a_linear_axis_is_made_then_it_has_room_around_it():
    values = [4.0, 4.0]

    axis = axis_for(values)

    assert axis == Axis(low=2.0, high=6.0, is_log=False)


def test_given_values_when_a_log_axis_is_made_then_it_spans_whole_decades():
    values = [2, 0, -3, None, 68]

    axis = axis_for(values, is_log=True)

    assert axis == Axis(low=1.0, high=100.0, is_log=True)
    assert axis.ticks() == [1.0, 10.0, 100.0]


@pytest.mark.parametrize(
    ("values", "expected"),
    [
        ([1000.0, 5000.0], Axis(low=1000.0, high=10000.0, is_log=True)),
        ([999.9999999, 5000.0], Axis(low=1000.0, high=10000.0, is_log=True)),
        ([20.0, 10000.0000001], Axis(low=10.0, high=10000.0, is_log=True)),
        ([999.0, 10001.0], Axis(low=100.0, high=100000.0, is_log=True)),
        ([1000.0, 1000.0], Axis(low=1000.0, high=10000.0, is_log=True)),
    ],
)
def test_given_values_a_hair_off_a_decade_when_a_log_axis_is_made_then_none_is_added(
    values: list[float],
    expected: Axis,
):
    assert axis_for(values, is_log=True) == expected


@pytest.mark.parametrize("values", [[], [None, None], [float("nan"), float("inf")]])
def test_given_nothing_to_place_when_an_axis_is_made_then_there_is_none(
    values: list[float | None],
):
    assert axis_for(values) is None


@pytest.mark.parametrize(
    ("axis", "value", "expected"),
    [
        (Axis(low=0.0, high=10.0), 2.5, 0.25),
        (Axis(low=1.0, high=100.0, is_log=True), 10.0, 0.5),
        (Axis(low=1.0, high=100.0, is_log=True), 0.0, None),
        (Axis(low=1.0, high=100.0, is_log=True), -4.0, None),
    ],
)
def test_given_a_value_when_placed_on_an_axis_then_it_is_a_fraction_of_its_length(
    axis: Axis,
    value: float,
    expected: float | None,
):
    assert axis.fraction(value) == expected


def test_given_a_gap_in_a_series_when_split_then_each_run_of_points_is_a_segment():
    x_values = [0, 1, None, 3, 4, None, None, 7]
    y_values = [10, 11, None, 13, None, 15, 16, 17]

    segments = line_segments(x_values, y_values)

    assert segments == [[(0.0, 10.0), (1.0, 11.0)], [(3.0, 13.0)], [(7.0, 17.0)]]


@pytest.mark.parametrize(
    ("style", "index", "expected"),
    [
        (SeriesStyle(color="#c0392b"), 0, (192, 57, 43)),
        (SeriesStyle(color="#f80"), 0, (255, 136, 0)),
        (SeriesStyle(color="tomato"), 1, (255, 127, 14)),
        (SeriesStyle(), 2, (44, 160, 44)),
        (None, 0, (31, 119, 180)),
        (None, 10, (31, 119, 180)),
    ],
)
def test_given_a_series_when_coloured_then_its_hex_colour_wins_over_its_turn(
    style: SeriesStyle | None,
    index: int,
    expected: tuple[int, int, int],
):
    assert series_color(style, index) == expected


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        (0.0, (68, 1, 84)),
        (5.0, (33, 145, 140)),
        (10.0, (253, 231, 37)),
        (2.5, (50, 73, 112)),
        (40.0, (253, 231, 37)),
    ],
)
def test_given_a_value_when_coloured_on_a_scale_then_low_is_dark_and_high_is_bright(
    value: float,
    expected: tuple[int, int, int],
):
    assert value_color(value, 0.0, 10.0) == expected


def test_given_one_value_for_every_point_when_coloured_then_it_is_the_middle_colour():
    assert value_color(3.0, 3.0, 3.0) == (33, 145, 140)


def test_given_a_point_a_log_axis_cannot_place_when_placed_then_the_line_breaks():
    axis = Axis(low=1.0, high=100.0, is_log=True)
    segment = [(1.0, 1.0), (2.0, 10.0), (3.0, 0.0), (4.0, 10.0), (5.0, 100.0)]

    def place(point: tuple[float, float]) -> tuple[float, float] | None:
        fraction = axis.fraction(point[1])
        return None if fraction is None else (point[0], fraction)

    runs = placed_runs(segment, place)

    assert runs == [[(1.0, 0.0), (2.0, 0.5)], [(4.0, 0.5), (5.0, 1.0)]]


def test_given_every_point_placeable_when_runs_are_placed_then_the_segment_is_one_run():
    segment = [(1.0, 1.0), (2.0, 10.0), (3.0, 100.0)]

    runs = placed_runs(segment, lambda point: (point[0], point[1] * 2))

    assert runs == [[(1.0, 2.0), (2.0, 20.0), (3.0, 200.0)]]


def test_given_no_point_placeable_when_runs_are_placed_then_there_is_no_run():
    segment = [(1.0, 0.0), (2.0, -5.0)]

    runs = placed_runs(segment, lambda _point: None)

    assert runs == []


def test_given_values_that_are_not_finite_when_split_then_each_ends_a_run():
    x_values = [0, 1, 2, 3, 4, 5]
    y_values = [10, float("nan"), 12, 13, float("inf"), 15]

    segments = line_segments(x_values, y_values)

    assert segments == [[(0.0, 10.0)], [(2.0, 12.0), (3.0, 13.0)], [(5.0, 15.0)]]


@pytest.mark.parametrize(
    ("values", "expected"),
    [
        ([3.0, 1.0, 2.0], (1.0, 3.0)),
        ([float("nan"), 4.0, float("inf"), -2.0], (-2.0, 4.0)),
        ([float("nan"), float("-inf")], None),
        ([], None),
    ],
)
def test_given_colour_values_when_ranged_then_only_finite_ones_count(
    values: list[float],
    expected: tuple[float, float] | None,
):
    assert value_range(values) == expected


@pytest.mark.parametrize(
    ("symbol", "expected"),
    [
        (MarkerSymbol.SQUARE, [(9.0, 19.0), (11.0, 19.0), (11.0, 21.0), (9.0, 21.0)]),
        (
            MarkerSymbol.SQUARE_OPEN,
            [(9.0, 19.0), (11.0, 19.0), (11.0, 21.0), (9.0, 21.0)],
        ),
        (MarkerSymbol.DIAMOND, [(10.0, 19.0), (11.0, 20.0), (10.0, 21.0), (9.0, 20.0)]),
        (MarkerSymbol.TRIANGLE_UP, [(10.0, 19.0), (11.0, 21.0), (9.0, 21.0)]),
        (MarkerSymbol.TRIANGLE_DOWN, [(9.0, 19.0), (11.0, 19.0), (10.0, 21.0)]),
        (MarkerSymbol.CIRCLE, None),
        (MarkerSymbol.CIRCLE_OPEN, None),
        (MarkerSymbol.CROSS, None),
        (MarkerSymbol.X, None),
        (None, None),
    ],
)
def test_given_a_marker_symbol_when_outlined_then_each_shape_has_its_own_corners(
    symbol: MarkerSymbol | None,
    expected: list[tuple[float, float]] | None,
):
    assert marker_polygon(symbol, (10.0, 20.0), 2.0) == expected


def test_given_a_star_when_outlined_then_it_has_five_points_and_five_inner_corners():
    corners = marker_polygon(MarkerSymbol.STAR, (10.0, 20.0), 2.0)

    assert corners is not None
    assert len(corners) == 10
    assert corners[0] == (10.0, 19.0)
    assert [
        round(((x - 10.0) ** 2 + (y - 20.0) ** 2) ** 0.5, 6) for x, y in corners
    ] == [
        1.0,
        0.4,
        1.0,
        0.4,
        1.0,
        0.4,
        1.0,
        0.4,
        1.0,
        0.4,
    ]


@pytest.mark.parametrize(
    ("widths", "available", "expected"),
    [
        ([30.0, 30.0, 30.0], 100.0, [[0, 1, 2]]),
        ([30.0, 30.0, 30.0], 70.0, [[0, 1], [2]]),
        ([30.0, 120.0, 30.0], 100.0, [[0], [1], [2]]),
        ([120.0], 100.0, [[0]]),
        ([], 100.0, []),
    ],
)
def test_given_legend_entries_when_laid_out_then_none_is_left_out(
    widths: list[float],
    available: float,
    expected: list[list[int]],
):
    assert legend_rows(widths, available) == expected


@pytest.mark.parametrize(
    ("rows", "max_rows", "expected"),
    [
        ([[0, 1], [2]], 3, ([[0, 1], [2]], 0)),
        ([[0, 1], [2], [3]], 3, ([[0, 1], [2], [3]], 0)),
        ([[0, 1], [2], [3], [4, 5]], 3, ([[0, 1], [2]], 3)),
        ([[0], [1], [2], [3], [4], [5], [6]], 2, ([[0]], 6)),
        ([], 3, ([], 0)),
    ],
)
def test_given_a_legend_longer_than_its_room_when_cut_then_the_rest_is_counted(
    rows: list[list[int]],
    max_rows: int,
    expected: tuple[list[list[int]], int],
):
    assert printed_legend_rows(rows, max_rows) == expected


@pytest.mark.parametrize(
    ("text", "max_width", "expected"),
    [
        ("Laser power", 11.0, "Laser power"),
        ("Laser power", 10.0, "Laser pow\u2026"),
        ("Laser power", 7.0, "Laser\u2026"),
        ("Laser power", 1.0, "\u2026"),
        ("Laser\npower", 11.0, "Laser power"),
        ("Laser\r\n  power", 7.0, "Laser\u2026"),
        ("", 5.0, ""),
    ],
)
def test_given_a_text_when_put_on_one_line_then_breaks_go_and_the_excess_is_an_ellipsis(
    text: str,
    max_width: float,
    expected: str,
):
    width_of = len

    assert on_one_line(text, max_width, width_of) == expected


@pytest.mark.parametrize(
    ("runs", "expected"),
    [
        (
            [[(1.0, 2.0)], [(3.0, 4.0), (5.0, 6.0)], [(7.0, 8.0)]],
            [(1.0, 2.0), (7.0, 8.0)],
        ),
        ([[(3.0, 4.0), (5.0, 6.0)]], []),
        ([], []),
    ],
)
def test_given_runs_of_points_when_searched_then_those_of_one_point_stand_alone(
    runs: list[list[tuple[float, float]]],
    expected: list[tuple[float, float]],
):
    assert lone_points(runs) == expected
