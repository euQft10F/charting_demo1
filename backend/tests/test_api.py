import pandas as pd
from fastapi.testclient import TestClient

from tests.helpers import ClientFor


def test_lists_each_index_with_its_own_dates(dataset: pd.DataFrame, client_for: ClientFor) -> None:
    # Index C starts a day late and stops a day early, with a gap between.
    nan = float("nan")
    client = client_for(dataset.assign(**{"Index C": [nan, 1.0, nan, 2.0, nan]}))
    res = client.get("/api/indices")

    assert res.status_code == 200
    assert res.json() == {
        "indices": [
            {
                "name": "Index A",
                "start": "2024-01-01",
                "end": "2024-01-05",
                "uploaded": False,
                "revision": None,
            },
            {
                "name": "Index B",
                "start": "2024-01-01",
                "end": "2024-01-05",
                "uploaded": False,
                "revision": None,
            },
            {
                "name": "Index C",
                "start": "2024-01-02",
                "end": "2024-01-04",
                "uploaded": False,
                "revision": None,
            },
        ]
    }


def test_returns_levels_of_requested_indices_in_request_order(client: TestClient) -> None:
    res = client.get("/api/levels", params={"names": ["Index B", "Index A"]})

    assert res.status_code == 200
    body = res.json()
    assert body["dates"] == [
        "2024-01-01",
        "2024-01-02",
        "2024-01-03",
        "2024-01-04",
        "2024-01-05",
    ]
    assert body["series"] == [
        {"name": "Index B", "values": [100.0, 102.0, 104.0, 90.0, 95.0]},
        {"name": "Index A", "values": [100.0, 110.0, 99.0, 105.0, 120.0]},
    ]


def test_unknown_index_is_rejected(client: TestClient) -> None:
    res = client.get("/api/levels", params={"names": ["Index A", "Nope"]})

    assert res.status_code == 404


def test_drawdowns_restart_their_running_maximum_at_the_start_of_the_window(
    client: TestClient,
) -> None:
    # Index A peaks at 110 on day 2, before the Window opens, so only a reset keeps it at 0.
    res = client.get(
        "/api/drawdowns",
        params={
            "benchmark": "Index A",
            "strategy": "Index B",
            "start": "2024-01-03",
            "end": "2024-01-05",
        },
    )

    assert res.status_code == 200
    assert res.json() == {
        "dates": ["2024-01-03", "2024-01-04", "2024-01-05"],
        "benchmark": {"name": "Index A", "values": [0.0, 0.0, 0.0]},
        "strategies": [{"name": "Index B", "values": [0.0, -13.4615, -8.6538]}],
        "empty_reason": None,
    }


def test_drawdowns_give_one_series_per_strategy_in_request_order(
    dataset: pd.DataFrame, client_for: ClientFor
) -> None:
    client = client_for(dataset.assign(**{"Index C": [100.0, 80.0, 90.0, 100.0, 70.0]}))
    res = client.get(
        "/api/drawdowns",
        params={
            "benchmark": "Index A",
            "strategy": ["Index C", "Index B"],
            "start": "2024-01-01",
            "end": "2024-01-05",
        },
    )

    assert res.status_code == 200
    assert res.json()["strategies"] == [
        {"name": "Index C", "values": [0.0, -20.0, -10.0, 0.0, -30.0]},
        {"name": "Index B", "values": [0.0, 0.0, 0.0, -13.4615, -8.6538]},
    ]


def test_drawdowns_without_a_benchmark_show_the_strategies_alone(client: TestClient) -> None:
    res = client.get(
        "/api/drawdowns",
        params={"strategy": "Index B", "start": "2024-01-01", "end": "2024-01-04"},
    )

    assert res.status_code == 200
    assert res.json() == {
        "dates": ["2024-01-01", "2024-01-02", "2024-01-03", "2024-01-04"],
        "benchmark": None,
        "strategies": [{"name": "Index B", "values": [0.0, 0.0, 0.0, -13.4615]}],
        "empty_reason": None,
    }


def test_drawdowns_reject_an_unknown_index(client: TestClient) -> None:
    window = {"start": "2024-01-01", "end": "2024-01-05"}
    for indices in (
        {"benchmark": "Nope", "strategy": "Index B"},
        {"benchmark": "Index A", "strategy": ["Index B", "Nope"]},
    ):
        res = client.get("/api/drawdowns", params={**indices, **window})

        assert res.status_code == 404
