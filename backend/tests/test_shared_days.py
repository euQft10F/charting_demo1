"""Indices whose dates differ are compared only on their Shared Days."""

import pandas as pd
import pytest
from fastapi.testclient import TestClient

NAN = float("nan")


@pytest.fixture
def dataset() -> pd.DataFrame:
    """Overrides the shared fixture: five business days, 2024-01-01 to 2024-01-05, with holes.

    Long and Late share Jan 2, 3 and 5; Late and Odd share no day; Long and Once share Jan 3.
    """
    return pd.DataFrame(
        {
            "Long": [100.0, 110.0, 99.0, 105.0, 120.0],
            "Late": [NAN, 50.0, 55.0, NAN, 44.0],
            "Odd": [80.0, NAN, NAN, 90.0, NAN],
            "Once": [NAN, NAN, 7.0, NAN, NAN],
            "Tiny": [0.000000123456, 0.000000130001, 0.1234567891, 1.0, 2.0],
        },
        index=pd.bdate_range("2024-01-01", periods=5),
    )


WEEK = {"start": "2024-01-01", "end": "2024-01-05"}


def get(client: TestClient, path: str, **params: str | list[str]) -> dict:
    res = client.get(f"/api/{path}", params=params)
    assert res.status_code == 200, res.text
    return res.json()


def test_levels_cover_only_the_days_on_which_every_requested_index_has_one(
    client: TestClient,
) -> None:
    body = get(client, "levels", names=["Long", "Late"])

    assert body["dates"] == ["2024-01-02", "2024-01-03", "2024-01-05"]
    assert body["series"] == [
        {"name": "Long", "values": [110.0, 99.0, 120.0]},
        {"name": "Late", "values": [50.0, 55.0, 44.0]},
    ]


def test_levels_are_not_rounded(client: TestClient) -> None:
    body = get(client, "levels", names="Tiny")

    assert body["series"][0]["values"] == [0.000000123456, 0.000000130001, 0.1234567891, 1.0, 2.0]


def test_drawdowns_use_only_shared_days(client: TestClient) -> None:
    body = get(client, "drawdowns", benchmark="Long", strategy="Late", **WEEK)

    assert body["dates"] == ["2024-01-02", "2024-01-03", "2024-01-05"]
    assert body["benchmark"]["values"] == [0.0, -10.0, 0.0]
    assert body["strategies"][0]["values"] == [0.0, 0.0, -20.0]


def test_drawdowns_without_a_benchmark_use_the_strategies_shared_days(client: TestClient) -> None:
    body = get(client, "drawdowns", strategy=["Late", "Tiny"], **WEEK)

    assert body["dates"] == ["2024-01-02", "2024-01-03", "2024-01-05"]
    assert body["empty_reason"] is None


def test_drawdown_periods_cope_with_a_benchmark_with_gaps(client: TestClient) -> None:
    body = get(client, "drawdown-periods", benchmark="Late", strategy="Long", **WEEK)

    assert body["periods"] == [{"start": "2024-01-03", "end": "2024-01-05"}]


def test_drawdown_periods_and_performance_agree_on_the_same_selection(client: TestClient) -> None:
    # Long alone falls 10% on Jan 3, which Late's missing Jan 4 has no part in; with Odd, only Jan 1
    # and Jan 4 are shared, and Long only rises.
    for strategy, expected in [("Late", ["2024-01-02 – 2024-01-03"]), ("Odd", [])]:
        selection = {"benchmark": "Long", "strategy": strategy, **WEEK}
        periods = get(client, "drawdown-periods", **selection)["periods"]
        performance = get(client, "drawdown-performance", **selection)

        assert [f"{p['start']} – {p['end']}" for p in periods] == expected
        assert (performance["tooltip_titles"] or []) == expected


def test_a_selection_without_shared_days_gives_empty_results(client: TestClient) -> None:
    selection = {"benchmark": "Late", "strategy": "Odd", **WEEK}

    assert get(client, "levels", names=["Late", "Odd"]) == {
        "dates": [],
        "series": [{"name": "Late", "values": []}, {"name": "Odd", "values": []}],
    }
    assert get(client, "drawdowns", **selection) == {
        "dates": [],
        "benchmark": {"name": "Late", "values": []},
        "strategies": [{"name": "Odd", "values": []}],
        "empty_reason": "no_shared_days",
    }
    assert get(client, "drawdown-periods", **selection) == {"periods": []}
    for path in ("drawdown-performance", "performance-buckets"):
        body = get(client, path, **selection)

        assert body["categories"] == []
        assert body["series"] == [{"name": "Late", "values": []}, {"name": "Odd", "values": []}]
        assert body["empty_reason"] == "no_shared_days"


def test_one_shared_day_is_too_few(client: TestClient) -> None:
    selection = {"benchmark": "Long", "strategy": "Once", **WEEK}

    assert get(client, "levels", names=["Long", "Once"])["dates"] == ["2024-01-03"]
    for path in ("drawdowns", "drawdown-performance", "performance-buckets"):
        assert get(client, path, **selection)["empty_reason"] == "too_few_days"


def test_a_window_holding_no_shared_day_is_too_few_rather_than_unshared(
    client: TestClient,
) -> None:
    window = {"start": "2024-01-04", "end": "2024-01-04"}

    body = get(client, "drawdowns", benchmark="Long", strategy="Late", **window)

    assert body["dates"] == []
    assert body["empty_reason"] == "too_few_days"
