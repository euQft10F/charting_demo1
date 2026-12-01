from collections.abc import Callable

import pandas as pd
import pytest
from fastapi.testclient import TestClient
from httpx2 import Response

from tests.helpers import CROWDED_DATES, CROWDED_LEVELS, EPISODE_DATES, EPISODE_LEVELS

# The Benchmark has three Drawdown Episodes (see test_drawdown_periods.py), one Level per day of
# EPISODE_DATES:
#   Jan 1 -> Jan 2:  100 -> 90   (-10%)
#   Mar 1 -> Mar 5:  110 -> 88   (-20%)
#   May 1 -> May 2:  120 -> 102  (-15%)
# The Strategy's Levels over the same days give it +10% in the second and -10% in the third;
# another Strategy, Index C, gives -5% and +20%.
BENCHMARK = EPISODE_LEVELS
STRATEGY = [100, 95, 95, 100, 200, 210, 220, 230, 140, 150, 135, 140]
OTHER_STRATEGY = [100, 100, 100, 100, 100, 98, 95, 96, 98, 50, 60, 60]


@pytest.fixture
def dataset() -> pd.DataFrame:
    """Overrides the shared fixture: twelve days, 2024-01-01 to 2024-05-03."""
    return pd.DataFrame(
        {"Index A": BENCHMARK, "Index B": STRATEGY, "Index C": OTHER_STRATEGY},
        index=pd.to_datetime(EPISODE_DATES),
    )


def request_performance(client: TestClient, **overrides: str | int | list[str]) -> Response:
    """Ask for the Drawdown Performance of Index A and B over the whole history."""
    params = {
        "benchmark": "Index A",
        "strategy": "Index B",
        "start": "2024-01-01",
        "end": "2024-05-03",
        "n": 2,
        **overrides,
    }
    return client.get("/api/drawdown-performance", params=params)


def get_drawdown_performance(client: TestClient, **overrides: str | int | list[str]) -> dict:
    res = request_performance(client, **overrides)
    assert res.status_code == 200
    return res.json()


def test_returns_each_index_over_each_of_the_deepest_drawdown_periods(client: TestClient) -> None:
    body = get_drawdown_performance(client)

    assert body["categories"] == ["Mar 2024 – Mar 2024", "May 2024 – May 2024"]
    assert [s["name"] for s in body["series"]] == ["Index A", "Index B"]
    assert body["series"][0]["values"] == pytest.approx([-0.20, -0.15])
    assert body["series"][1]["values"] == pytest.approx([0.10, -0.10])


def test_gives_one_series_per_strategy_after_the_benchmark_in_request_order(
    client: TestClient,
) -> None:
    body = get_drawdown_performance(client, strategy=["Index C", "Index B"])

    assert [s["name"] for s in body["series"]] == ["Index A", "Index C", "Index B"]
    assert body["series"][0]["values"] == pytest.approx([-0.20, -0.15])
    assert body["series"][1]["values"] == pytest.approx([-0.05, 0.20])
    assert body["series"][2]["values"] == pytest.approx([0.10, -0.10])


def test_each_strategy_returns_what_it_returns_alone(client: TestClient) -> None:
    together = get_drawdown_performance(client, strategy=["Index B", "Index C"], n=10)

    for name, series in zip(["Index B", "Index C"], together["series"][1:], strict=True):
        alone = get_drawdown_performance(client, strategy=name, n=10)
        assert alone["categories"] == together["categories"]
        assert series == alone["series"][1]


def test_labels_name_the_month_and_year_of_the_peak_and_the_trough(
    client_for: Callable[[pd.DataFrame], TestClient],
) -> None:
    # Peak 2021-12-30 (100), trough 2022-03-01 (80);
    # then peak 2022-06-01 (110), trough 2022-09-01 (55).
    dates = pd.to_datetime(["2021-12-30", "2022-03-01", "2022-04-01", "2022-06-01", "2022-09-01"])
    levels = pd.DataFrame(
        {"Index A": [100, 80, 110, 110, 55], "Index B": [50, 60, 66, 66, 33]}, index=dates
    )

    body = get_drawdown_performance(client_for(levels), start="2021-12-30", end="2022-09-01")

    assert body["categories"] == ["Dec 2021 – Mar 2022", "Jun 2022 – Sep 2022"]
    assert body["series"][0]["values"] == pytest.approx([-0.20, -0.50])
    assert body["series"][1]["values"] == pytest.approx([0.20, -0.50])


def test_gives_each_period_s_full_dates_as_the_hover_title(client: TestClient) -> None:
    body = get_drawdown_performance(client)

    assert body["tooltip_titles"] == ["2024-03-01 – 2024-03-05", "2024-05-01 – 2024-05-02"]


def test_only_uses_periods_inside_the_window(client: TestClient) -> None:
    # The Window starts after the first two episodes, leaving only May 1 -> May 2.
    body = get_drawdown_performance(client, start="2024-04-01", n=10)

    assert body["categories"] == ["May 2024 – May 2024"]
    assert body["series"][0]["values"] == pytest.approx([-0.15])
    assert body["series"][1]["values"] == pytest.approx([-0.10])


def test_fewer_periods_than_n_are_returned_when_there_are_not_enough_episodes(
    client: TestClient,
) -> None:
    assert len(get_drawdown_performance(client, n=10)["categories"]) == 3


def test_a_window_without_any_drawdown_is_empty(client: TestClient) -> None:
    # Jan 4 (100) to Mar 1 (110): the Benchmark only rises.
    body = get_drawdown_performance(client, start="2024-01-04", end="2024-03-01")

    assert body["categories"] == []
    assert body["series"] == [
        {"name": "Index A", "values": []},
        {"name": "Index B", "values": []},
    ]


def test_unknown_index_is_rejected(client: TestClient) -> None:
    for overrides in (
        {"benchmark": "Nope"},
        {"strategy": "Nope"},
        {"strategy": ["Index B", "Nope", "Index C"]},
    ):
        assert request_performance(client, **overrides).status_code == 404


def test_needs_one_to_five_strategies(client_for: Callable[[pd.DataFrame], TestClient]) -> None:
    six = [f"Strategy {i}" for i in range(1, 7)]
    dates = pd.bdate_range("2024-01-01", periods=len(BENCHMARK))
    client = client_for(pd.DataFrame({"Index A": BENCHMARK} | dict.fromkeys(six, STRATEGY), dates))

    assert request_performance(client, strategy=[]).status_code == 422
    assert request_performance(client, strategy=six[:5]).status_code == 200
    assert request_performance(client, strategy=six).status_code == 422


def test_n_must_be_between_1_and_10(client: TestClient) -> None:
    for n in (0, 11):
        assert request_performance(client, n=n).status_code == 422


def test_uses_only_periods_spaced_a_month_from_the_recovery_of_a_deeper_one(
    client_for: Callable[[pd.DataFrame], TestClient],
) -> None:
    # The -20% episode (peak Jan 3) comes the day the -30% one is recovered, so the -10% one of June
    # takes its place.
    levels = pd.DataFrame(
        {"Index A": CROWDED_LEVELS, "Index B": [100, 70, 100, 90, 100, 100, 99]},
        index=pd.to_datetime(CROWDED_DATES),
    )

    body = get_drawdown_performance(client_for(levels), start="2024-01-01", end="2024-06-04")

    assert body["categories"] == ["Jan 2024 – Jan 2024", "Jun 2024 – Jun 2024"]
    assert body["series"][0]["values"] == pytest.approx([-0.30, -0.10])
    assert body["series"][1]["values"] == pytest.approx([-0.30, -0.01])
