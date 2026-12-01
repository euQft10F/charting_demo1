from collections.abc import Callable, Iterator

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app.data import get_dataset
from app.main import app
from tests.helpers import CROWDED_DATES, CROWDED_LEVELS, EPISODE_DATES, EPISODE_LEVELS

EPISODE_1 = {"start": "2024-01-01", "end": "2024-01-02"}
EPISODE_2 = {"start": "2024-03-01", "end": "2024-03-05"}
EPISODE_3 = {"start": "2024-05-01", "end": "2024-05-02"}

Fetch = Callable[..., list[dict[str, str]]]


@pytest.fixture
def periods() -> Iterator[Fetch]:
    """Fetch the Drawdown Periods of a Benchmark with the given Levels on the given days."""

    def fetch(
        levels: list[float] = EPISODE_LEVELS,
        dates: list[str] = EPISODE_DATES,
        n: int = 2,
        **window: str,
    ) -> list[dict[str, str]]:
        days = pd.DatetimeIndex(dates)
        app.dependency_overrides[get_dataset] = lambda: pd.DataFrame({"Bench": levels}, index=days)
        with TestClient(app) as client:
            res = client.get(
                "/api/drawdown-periods",
                params={
                    "benchmark": "Bench",
                    "start": window.get("start", str(days[0].date())),
                    "end": window.get("end", str(days[-1].date())),
                    "n": n,
                },
            )
        assert res.status_code == 200
        return res.json()["periods"]

    yield fetch
    app.dependency_overrides.clear()


def test_selects_the_n_deepest_episodes(periods: Fetch) -> None:
    assert periods(n=1) == [EPISODE_2]
    assert periods(n=2) == [EPISODE_2, EPISODE_3]


def test_returns_periods_in_chronological_order_not_by_depth(periods: Fetch) -> None:
    assert periods(n=3) == [EPISODE_1, EPISODE_2, EPISODE_3]


def test_an_unrecovered_final_episode_counts(periods: Fetch) -> None:
    # The last episode is still under water when the Window ends; it spans peak to trough.
    assert periods(n=1, start="2024-05-01") == [EPISODE_3]


def test_an_unrecovered_episode_ending_at_its_trough_on_the_last_day_counts(
    periods: Fetch,
) -> None:
    assert periods(
        levels=[100, 105, 90], dates=["2024-01-01", "2024-01-02", "2024-01-03"], n=1
    ) == [{"start": "2024-01-02", "end": "2024-01-03"}]


def test_returns_fewer_than_n_when_there_are_not_enough_episodes(periods: Fetch) -> None:
    assert periods(n=10) == [EPISODE_1, EPISODE_2, EPISODE_3]


def test_a_window_without_any_drawdown_has_no_periods(periods: Fetch) -> None:
    assert periods(levels=[100, 101, 102, 103], dates=EPISODE_DATES[:4], n=5) == []


def test_episodes_are_measured_from_the_start_of_the_window(periods: Fetch) -> None:
    # The Mar 1 peak lies before this Window, so the Window's own peak is Mar 4 (99 -> 88 -> 105).
    assert periods(n=1, start="2024-03-04", end="2024-03-06") == [
        {"start": "2024-03-04", "end": "2024-03-05"}
    ]


def test_a_recovery_to_exactly_the_peak_ends_the_episode(periods: Fetch) -> None:
    # 100 -> 90 -> 100 is one episode; the next dip from the regained 100 is a separate one.
    assert periods(
        levels=[100, 90, 100, 100, 95, 100],
        dates=["2024-01-01", "2024-01-02", "2024-01-03", "2024-03-01", "2024-03-04", "2024-03-05"],
        n=2,
    ) == [
        {"start": "2024-01-01", "end": "2024-01-02"},
        {"start": "2024-03-01", "end": "2024-03-04"},
    ]


def test_n_must_be_between_1_and_10(client: TestClient) -> None:
    for n in (0, 11):
        res = client.get(
            "/api/drawdown-periods",
            params={"benchmark": "Index A", "start": "2024-01-01", "end": "2024-01-05", "n": n},
        )
        assert res.status_code == 422


def test_rejects_an_unknown_benchmark(client: TestClient) -> None:
    res = client.get(
        "/api/drawdown-periods",
        params={"benchmark": "Nope", "start": "2024-01-01", "end": "2024-01-05", "n": 2},
    )

    assert res.status_code == 404


def test_a_period_is_cut_at_12_months_ending_at_the_deepest_drawdown_within_them(
    periods: Fetch,
) -> None:
    # One episode, 17 months from peak to its deepest point; within 12 months of the peak the
    # deepest Drawdown is the Mar 2024 one.
    assert periods(
        levels=[100, 80, 60],
        dates=["2024-01-01", "2024-03-01", "2025-06-03"],
        n=1,
    ) == [{"start": "2024-01-01", "end": "2024-03-01"}]


@pytest.mark.parametrize(
    ("deepest_day", "end"),
    [
        pytest.param("2025-01-01", "2025-01-01", id="exactly-12-months-is-kept"),
        pytest.param("2025-01-02", "2024-03-01", id="a-day-more-is-cut"),
    ],
)
def test_a_period_may_last_exactly_12_months_but_no_longer(
    periods: Fetch, deepest_day: str, end: str
) -> None:
    assert periods(levels=[100, 80, 60], dates=["2024-01-01", "2024-03-01", deepest_day], n=1) == [
        {"start": "2024-01-01", "end": end}
    ]


def test_a_cut_episode_ranks_by_the_depth_within_its_12_months(periods: Fetch) -> None:
    # The Jan 2024 episode falls to -50% in the end, but only to -5% within 12 months of its peak,
    # so the -10% episode of Jan 2023 is the deeper one.
    assert periods(
        levels=[100, 90, 100, 100, 95, 50],
        dates=[
            "2023-01-02",
            "2023-01-03",
            "2023-01-04",
            "2024-01-01",
            "2024-02-01",
            "2025-06-03",
        ],
        n=1,
    ) == [{"start": "2023-01-02", "end": "2023-01-03"}]


def test_a_period_peaking_within_a_month_of_a_chosen_ones_recovery_gives_way(
    periods: Fetch,
) -> None:
    # The -20% episode peaks the day the -30% one recovers, so the -10% episode takes its place.
    assert periods(levels=CROWDED_LEVELS, dates=CROWDED_DATES, n=2) == [
        {"start": "2024-01-01", "end": "2024-01-02"},
        {"start": "2024-06-03", "end": "2024-06-04"},
    ]


@pytest.mark.parametrize(
    ("second_peak", "second_trough", "expected"),
    [
        pytest.param("2024-02-03", "2024-02-04", 2, id="exactly-a-month-is-allowed"),
        pytest.param("2024-02-02", "2024-02-03", 1, id="a-day-sooner-gives-way"),
    ],
)
def test_a_period_may_peak_exactly_a_month_after_a_chosen_ones_recovery_but_not_sooner(
    periods: Fetch, second_peak: str, second_trough: str, expected: int
) -> None:
    # The -30% episode is recovered on Jan 3, so the -20% one may peak from Feb 3 on.
    found = periods(
        levels=[100, 70, 100, 100, 80],
        dates=["2024-01-01", "2024-01-02", "2024-01-03", second_peak, second_trough],
        n=2,
    )

    assert (
        found
        == [
            {"start": "2024-01-01", "end": "2024-01-02"},
            {"start": second_peak, "end": second_trough},
        ][:expected]
    )


def test_a_deeper_period_beats_an_earlier_shallower_one_too_close_to_it(periods: Fetch) -> None:
    # The -10% episode is recovered on Jan 3, the day the -30% one peaks.
    assert periods(
        levels=[100, 90, 100, 70],
        dates=["2024-01-01", "2024-01-02", "2024-01-03", "2024-01-04"],
        n=2,
    ) == [{"start": "2024-01-03", "end": "2024-01-04"}]


def test_of_two_equally_deep_periods_too_close_the_earlier_is_taken(periods: Fetch) -> None:
    assert periods(
        levels=[100, 90, 100, 90],
        dates=["2024-01-01", "2024-01-02", "2024-01-03", "2024-01-04"],
        n=2,
    ) == [{"start": "2024-01-01", "end": "2024-01-02"}]


def test_the_gap_runs_from_the_recovery_not_from_the_trough(periods: Fetch) -> None:
    # The first episode bottoms out on Jan 2 and is recovered on Mar 1, two months later. A dip
    # peaking that very day is too close, but one peaking a month after it, from a flat stretch at
    # the highs, is fine.
    first = ["2024-01-01", "2024-01-02", "2024-03-01"]

    assert periods(levels=[100, 70, 100, 80], dates=[*first, "2024-03-04"], n=2) == [
        {"start": "2024-01-01", "end": "2024-01-02"}
    ]
    assert periods(
        levels=[100, 70, 100, 100, 80], dates=[*first, "2024-04-01", "2024-04-02"], n=2
    ) == [
        {"start": "2024-01-01", "end": "2024-01-02"},
        {"start": "2024-04-01", "end": "2024-04-02"},
    ]


def test_the_gap_runs_from_the_end_of_a_cut_episode_not_from_where_it_was_cut(
    periods: Fetch,
) -> None:
    # The first episode is cut at 12 months, but is only recovered on 2025-07-01. A dip peaking on
    # 2025-07-10 is too close to that.
    assert periods(
        levels=[100, 80, 60, 100, 100, 90],
        dates=[
            "2024-01-01",
            "2024-03-01",
            "2025-06-03",
            "2025-07-01",
            "2025-07-10",
            "2025-07-11",
        ],
        n=2,
    ) == [{"start": "2024-01-01", "end": "2024-03-01"}]


def test_only_the_gap_to_chosen_periods_counts(periods: Fetch) -> None:
    # The -20% episode (peak Mar 4) is within a month of the shallow -5% episode's recovery on
    # Mar 1, but that one is not among the 2 deepest, so it does not stand in the way.
    assert periods(
        levels=[100, 70, 100, 95, 100, 100, 80],
        dates=[
            "2024-01-01",
            "2024-01-02",
            "2024-01-03",
            "2024-01-04",
            "2024-03-01",
            "2024-03-04",
            "2024-03-05",
        ],
        n=2,
    ) == [
        {"start": "2024-01-01", "end": "2024-01-02"},
        {"start": "2024-03-04", "end": "2024-03-05"},
    ]
