from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from pytest import MonkeyPatch, Pytester

func_test_header = """
        import pytest

        import jig
        from jig.pytest_jig.db import StateStore

        def stored_progress(case_id):
            state = StateStore().get_document()
            progress = state.modules["test_1"].cases[case_id].progress
            return progress and progress.model_dump()
        """


def test_a_new_bar_is_shown_empty(pytester: Pytester, jig_opts: list[str]):
    pytester.makepyfile(
        test_1=f"""{func_test_header}
        def test_a():
            jig.ProgressBar(label="Frames acquired", total=400)

            assert stored_progress("test_a") == {{
                "label": "Frames acquired", "done": 0, "total": 400,
            }}
    """,
    )
    result = pytester.runpytest(*jig_opts)
    result.assert_outcomes(passed=1)


def test_updates_are_written_twice_a_second_at_most(
    pytester: Pytester,
    jig_opts: list[str],
):
    pytester.makepyfile(
        test_1=f"""{func_test_header}
        def test_a():
            now = [100.0]
            bar = jig.ProgressBar("Frames acquired", 400, clock=lambda: now[0])

            now[0] = 100.4
            bar.update(10)
            assert stored_progress("test_a")["done"] == 0

            now[0] = 100.5
            bar.update(12)
            assert stored_progress("test_a")["done"] == 12

            now[0] = 100.9
            bar.update(20)
            assert stored_progress("test_a")["done"] == 12
    """,
    )
    result = pytester.runpytest(*jig_opts)
    result.assert_outcomes(passed=1)


def test_the_last_item_is_written_at_once(pytester: Pytester, jig_opts: list[str]):
    pytester.makepyfile(
        test_1=f"""{func_test_header}
        def test_a():
            bar = jig.ProgressBar("Frames acquired", 400, clock=lambda: 100.0)

            bar.update(400)

            assert stored_progress("test_a")["done"] == 400
    """,
    )
    result = pytester.runpytest(*jig_opts)
    result.assert_outcomes(passed=1)


def test_a_new_attempt_starts_without_the_bar_of_the_last_one(
    pytester: Pytester,
    jig_opts: list[str],
):
    pytester.makepyfile(
        test_1=f"""{func_test_header}
        @pytest.mark.attempt(2)
        def test_a():
            assert stored_progress("test_a") is None

            jig.ProgressBar(label="Frames acquired", total=400)

            assert jig.get_current_attempt() == 2
    """,
    )
    result = pytester.runpytest(*jig_opts)
    result.assert_outcomes(passed=1)


def test_the_report_does_not_keep_the_bar(pytester: Pytester, jig_opts: list[str]):
    pytester.makepyfile(
        test_1=f"""{func_test_header}
        def test_a():
            jig.ProgressBar(label="Frames acquired", total=400).update(400)

        def test_b():
            case = jig.get_current_report().modules["test_1"].cases["test_a"]
            assert "progress" not in case.model_dump()
    """,
    )
    result = pytester.runpytest(*jig_opts)
    result.assert_outcomes(passed=2)


def test_a_count_that_makes_no_sense_is_refused(
    pytester: Pytester,
    jig_opts: list[str],
):
    pytester.makepyfile(
        test_1=f"""{func_test_header}
        @pytest.mark.parametrize(
            ("label", "total"),
            [("Frames acquired", 0), ("Frames acquired", -1), ("", 400)],
        )
        def test_bar(label, total):
            with pytest.raises(ValueError):
                jig.ProgressBar(label=label, total=total)

        @pytest.mark.parametrize("done", [-1, 401])
        def test_update(done):
            bar = jig.ProgressBar(label="Frames acquired", total=400)

            with pytest.raises(ValueError):
                bar.update(done)
    """,
    )
    result = pytester.runpytest(*jig_opts)
    result.assert_outcomes(passed=5)


def test_a_bar_outside_of_a_test_is_refused(
    pytester: Pytester,
    jig_opts: list[str],
    monkeypatch: MonkeyPatch,
):
    monkeypatch.delenv("PYTEST_CURRENT_TEST")
    pytester.makepyfile(
        test_1=f"""{func_test_header}
        with pytest.raises(RuntimeError, match="ProgressBar can't be called outside"):
            jig.ProgressBar(label="Frames acquired", total=400)

        def test_a():
            pass
    """,
    )
    result = pytester.runpytest(*jig_opts)
    result.assert_outcomes(passed=1)
