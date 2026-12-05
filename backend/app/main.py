import datetime as dt
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from typing import Annotated

import pandas as pd
from fastapi import Depends, FastAPI, HTTPException, Query

from app.buckets import BUCKET_LABELS, Frequency, bucket_means
from app.data import get_dataset
from app.drawdowns import Episode, deepest_drawdown_episodes, drawdown
from app.schemas import (
    BarsResponse,
    DrawdownPeriod,
    DrawdownPeriodsResponse,
    DrawdownsResponse,
    IndicesResponse,
    LevelsResponse,
    Series,
)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None]:
    # Generate the data at startup, honouring a test override of the dependency.
    app.dependency_overrides.get(get_dataset, get_dataset)()
    yield


app = FastAPI(title="Performance Charting", lifespan=lifespan)

Dataset = Annotated[pd.DataFrame, Depends(get_dataset)]

# The most Strategies one chart compares against its Benchmark (keep in step with the frontend's).
MAX_STRATEGIES = 5
# The Strategies a chart compares, as a repeated `strategy` query parameter.
Strategies = Annotated[list[str], Query(min_length=1, max_length=MAX_STRATEGIES)]
# How many of the Benchmark's deepest Drawdown Periods a chart shows, as the `n` query parameter.
PeriodCount = Annotated[int, Query(ge=1, le=10)]


def window_of(data: Dataset, start: dt.date, end: dt.date) -> pd.DataFrame:
    """The days of the Window; a running maximum over them starts afresh on the first day."""
    return data.loc[pd.Timestamp(start) : pd.Timestamp(end)]


# The Levels of the days from the `start` to the `end` query parameter.
Window = Annotated[pd.DataFrame, Depends(window_of)]


def require_known(levels: pd.DataFrame, names: list[str]) -> None:
    unknown = [n for n in names if n not in levels.columns]
    if unknown:
        raise HTTPException(404, f"Unknown Index: {', '.join(unknown)}")


def rounded_series(name: str, values: pd.Series) -> Series:
    return Series(name=name, values=values.round(4).tolist())


@app.get("/api/indices")
def list_indices(data: Dataset) -> IndicesResponse:
    return IndicesResponse(
        indices=list(data.columns),
        start=data.index[0].date(),
        end=data.index[-1].date(),
    )


@app.get("/api/drawdown-periods")
def drawdown_periods(window: Window, benchmark: str, n: PeriodCount = 2) -> DrawdownPeriodsResponse:
    require_known(window, [benchmark])
    return DrawdownPeriodsResponse(
        periods=[
            DrawdownPeriod(start=e.peak.date(), end=e.trough.date())
            for e in deepest_drawdown_episodes(window[benchmark], n)
        ]
    )


def period_label(episode: Episode) -> str:
    """E.g. "Jan 2022 – Sep 2022"."""
    return f"{episode.peak:%b %Y} – {episode.trough:%b %Y}"


@app.get("/api/drawdown-performance")
def drawdown_performance(
    window: Window, benchmark: str, strategy: Strategies, n: PeriodCount = 2
) -> BarsResponse:
    names = [benchmark, *strategy]
    require_known(window, names)
    episodes = deepest_drawdown_episodes(window[benchmark], n)
    peaks = [e.peak for e in episodes]
    troughs = [e.trough for e in episodes]
    # One row per Drawdown Period, one column per Index.
    returns = window.loc[troughs, names].to_numpy() / window.loc[peaks, names].to_numpy() - 1

    return BarsResponse(
        categories=[period_label(e) for e in episodes],
        tooltip_titles=[f"{e.peak.date()} – {e.trough.date()}" for e in episodes],
        series=[
            Series(name=name, values=values)
            for name, values in zip(names, returns.T.tolist(), strict=True)
        ],
    )


@app.get("/api/drawdowns")
def drawdowns(
    window: Window, strategy: Strategies, benchmark: str | None = None
) -> DrawdownsResponse:
    require_known(window, [benchmark, *strategy] if benchmark else strategy)

    def drawdown_series(name: str) -> Series:
        return rounded_series(name, drawdown(window[name]))

    return DrawdownsResponse(
        dates=[d.date() for d in window.index],
        benchmark=drawdown_series(benchmark) if benchmark else None,
        strategies=[drawdown_series(s) for s in strategy],
    )


@app.get("/api/levels")
def levels(data: Dataset, names: Annotated[list[str], Query()]) -> LevelsResponse:
    require_known(data, names)
    return LevelsResponse(
        dates=[d.date() for d in data.index],
        series=[rounded_series(name, data[name]) for name in names],
    )


@app.get("/api/performance-buckets")
def performance_buckets(
    window: Window,
    benchmark: str,
    strategy: Strategies,
    frequency: Frequency = "daily",
) -> BarsResponse:
    names = [benchmark, *strategy]
    require_known(window, names)
    means = bucket_means(window, benchmark, strategy, frequency)
    return BarsResponse(
        categories=BUCKET_LABELS if means[0] else [],
        series=[
            Series(name=name, values=values) for name, values in zip(names, means, strict=True)
        ],
    )
