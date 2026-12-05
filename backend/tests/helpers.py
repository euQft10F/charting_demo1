from collections.abc import Callable

import pandas as pd
from fastapi.testclient import TestClient
from httpx2 import Response

# What the `client_for` fixture gives.
ClientFor = Callable[[pd.DataFrame], TestClient]

# Three Drawdown Episodes, listed with their peak, trough and depth:
#   Jan 1 (100) -> Jan 2 (90), regained Jan 4:     -10%
#   Mar 1 (110) -> Mar 5 (88), regained Mar 7:     -20%
#   May 1 (120) -> May 2 (102), never regained:    -15%
# Each starts a month or more after the previous one is regained, so all three are Drawdown Periods.
EPISODE_LEVELS: list[float] = [100, 90, 95, 100, 110, 99, 88, 105, 110, 120, 102, 115]
EPISODE_DATES = [
    "2024-01-01",
    "2024-01-02",
    "2024-01-03",
    "2024-01-04",
    "2024-03-01",
    "2024-03-04",
    "2024-03-05",
    "2024-03-06",
    "2024-03-07",
    "2024-05-01",
    "2024-05-02",
    "2024-05-03",
]

# Three Drawdown Episodes, the second starting the day the first is recovered:
#   Jan 1 (100) -> Jan 2 (70), recovered Jan 3:    -30%
#   Jan 3 (100) -> Jan 4 (80), recovered Jan 5:    -20%
#   Jun 3 (100) -> Jun 4 (90), never recovered:    -10%
CROWDED_LEVELS: list[float] = [100, 70, 100, 80, 100, 100, 90]
CROWDED_DATES = [
    "2024-01-01",
    "2024-01-02",
    "2024-01-03",
    "2024-01-04",
    "2024-01-05",
    "2024-06-03",
    "2024-06-04",
]


def levels_from(returns: list[float]) -> list[float]:
    """Levels that start at 100 and compound each return in turn."""
    levels = [100.0]
    for r in returns:
        levels.append(levels[-1] * (1 + r))
    return levels


def request_buckets(client: TestClient, **overrides: str | list[str]) -> Response:
    """Ask for Performance Buckets of hand-built Index A and B, over 2024-01-01 to 2024-01-15.

    A list of `strategy` names asks for several Strategies."""
    params = {
        "benchmark": "Index A",
        "strategy": "Index B",
        "start": "2024-01-01",
        "end": "2024-01-15",
        **overrides,
    }
    return client.get("/api/performance-buckets", params=params)


def get_buckets(client: TestClient, **overrides: str | list[str]) -> dict:
    res = request_buckets(client, **overrides)
    assert res.status_code == 200
    return res.json()
