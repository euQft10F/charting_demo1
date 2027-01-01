import datetime as dt
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from typing import Annotated, NamedTuple

import pandas as pd
from fastapi import Depends, FastAPI, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.buckets import BUCKET_LABELS, Frequency, bucket_means
from app.catalogue import Catalogue, UnknownIndex
from app.data import get_dataset
from app.drawdowns import Episode, deepest_drawdown_episodes, drawdown
from app.owner import get_owner
from app.schemas import (
    BarsResponse,
    DrawdownPeriod,
    DrawdownPeriodsResponse,
    DrawdownsResponse,
    EmptyReason,
    IndicesResponse,
    LevelsResponse,
    Series,
    UploadRequest,
)
from app.uploads import NameTaken, UploadStore, get_upload_store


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


Owner = Annotated[str, Depends(get_owner)]
Store = Annotated[UploadStore, Depends(get_upload_store)]


def get_catalogue(data: Dataset, owner: Owner, store: Store) -> Catalogue:
    return Catalogue(data, store.get(owner))


Charted = Annotated[Catalogue, Depends(get_catalogue)]


@app.exception_handler(UnknownIndex)
def unknown_index(request: Request, error: UnknownIndex) -> JSONResponse:
    return JSONResponse({"detail": str(error)}, status_code=404)


@app.exception_handler(NameTaken)
def name_taken(request: Request, error: NameTaken) -> JSONResponse:
    return JSONResponse({"detail": str(error)}, status_code=409)


@app.exception_handler(RequestValidationError)
def invalid_request(request: Request, error: RequestValidationError) -> JSONResponse:
    """A 422 whose `detail` is one string, to show as it is, rather than FastAPI's list."""
    messages = [
        # Our own checks say it all; Pydantic's need to say where.
        problem["msg"].removeprefix("Value error, ")
        if problem["type"] == "value_error"
        else f"{'.'.join(str(part) for part in problem['loc'][1:])}: {problem['msg']}."
        for problem in error.errors()
    ]
    return JSONResponse({"detail": " ".join(messages)}, status_code=422)


class Window(NamedTuple):
    """The days from the `start` to the `end` query parameter."""

    start: dt.date
    end: dt.date

    def cut(self, levels: pd.DataFrame) -> pd.DataFrame:
        """The days of the Window; a running maximum over them starts afresh on the first day."""
        return levels.loc[pd.Timestamp(self.start) : pd.Timestamp(self.end)]


def window_of(start: dt.date, end: dt.date) -> Window:
    return Window(start, end)


Windowed = Annotated[Window, Depends(window_of)]


def empty_reason(levels: pd.DataFrame, window: pd.DataFrame) -> EmptyReason:
    """Why `window`, cut from the selection's `levels`, has nothing to draw."""
    if levels.empty:
        return "no_shared_days"
    return "too_few_days" if len(window) < 2 else None


@app.get("/api/indices")
def list_indices(catalogue: Charted) -> IndicesResponse:
    return IndicesResponse(indices=catalogue.entries())


@app.post("/api/indices", status_code=201)
def upload_indices(
    upload: UploadRequest, data: Dataset, owner: Owner, store: Store
) -> IndicesResponse:
    """Stores all the Indices, or none of them; answers with the new entries."""
    new = {
        i.name: pd.Series(i.values, index=pd.DatetimeIndex(i.dates), name=i.name).sort_index()
        for i in upload.indices
    }
    store.add(owner, new, reserved=[str(c) for c in data.columns])
    return IndicesResponse(indices=[e for e in Catalogue(data, new).entries() if e.uploaded])


@app.get("/api/drawdown-periods")
def drawdown_periods(
    catalogue: Charted,
    window: Windowed,
    benchmark: str,
    strategy: Strategies,
    n: PeriodCount = 2,
) -> DrawdownPeriodsResponse:
    """The Strategies count only towards the Shared Days, as on the chart."""
    levels = window.cut(catalogue.levels([benchmark, *strategy]))
    return DrawdownPeriodsResponse(
        periods=[
            DrawdownPeriod(start=e.peak.date(), end=e.trough.date())
            for e in deepest_drawdown_episodes(levels[benchmark], n)
        ]
    )


def period_label(episode: Episode) -> str:
    """E.g. "Jan 2022 – Sep 2022"."""
    return f"{episode.peak:%b %Y} – {episode.trough:%b %Y}"


@app.get("/api/drawdown-performance")
def drawdown_performance(
    catalogue: Charted,
    window: Windowed,
    benchmark: str,
    strategy: Strategies,
    n: PeriodCount = 2,
) -> BarsResponse:
    names = [benchmark, *strategy]
    shared = catalogue.levels(names)
    levels = window.cut(shared)
    episodes = deepest_drawdown_episodes(levels[benchmark], n)
    peaks = [e.peak for e in episodes]
    troughs = [e.trough for e in episodes]
    # One row per Drawdown Period, one column per Index.
    returns = levels.loc[troughs, names].to_numpy() / levels.loc[peaks, names].to_numpy() - 1

    return BarsResponse(
        categories=[period_label(e) for e in episodes],
        tooltip_titles=[f"{e.peak.date()} – {e.trough.date()}" for e in episodes],
        series=[
            Series(name=name, values=values)
            for name, values in zip(names, returns.T.tolist(), strict=True)
        ],
        empty_reason=empty_reason(shared, levels),
    )


@app.get("/api/drawdowns")
def drawdowns(
    catalogue: Charted, window: Windowed, strategy: Strategies, benchmark: str | None = None
) -> DrawdownsResponse:
    shared = catalogue.levels([benchmark, *strategy] if benchmark else strategy)
    levels = window.cut(shared)

    def drawdown_series(name: str) -> Series:
        return Series(name=name, values=drawdown(levels[name]).round(4).tolist())

    return DrawdownsResponse(
        dates=[d.date() for d in levels.index],
        benchmark=drawdown_series(benchmark) if benchmark else None,
        strategies=[drawdown_series(s) for s in strategy],
        empty_reason=empty_reason(shared, levels),
    )


@app.get("/api/levels")
def levels(catalogue: Charted, names: Annotated[list[str], Query()]) -> LevelsResponse:
    """The whole history of the named Indices' Shared Days; the browser cuts the Window."""
    shared = catalogue.levels(names)
    return LevelsResponse(
        dates=[d.date() for d in shared.index],
        series=[Series(name=name, values=shared[name].tolist()) for name in names],
    )


@app.get("/api/performance-buckets")
def performance_buckets(
    catalogue: Charted,
    window: Windowed,
    benchmark: str,
    strategy: Strategies,
    frequency: Frequency = "daily",
) -> BarsResponse:
    names = [benchmark, *strategy]
    shared = catalogue.levels(names)
    levels = window.cut(shared)
    means = bucket_means(levels, benchmark, strategy, frequency)
    return BarsResponse(
        categories=BUCKET_LABELS if means[0] else [],
        series=[
            Series(name=name, values=values) for name, values in zip(names, means, strict=True)
        ],
        empty_reason=empty_reason(shared, levels),
    )
