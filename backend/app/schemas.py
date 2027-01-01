import datetime as dt
from typing import Literal

from pydantic import BaseModel

# Why there is nothing, or nothing worth drawing, to show: the selected Indices have no Shared Days,
# or the Window holds fewer than two of them. None otherwise.
EmptyReason = Literal["no_shared_days", "too_few_days"] | None


class IndexInfo(BaseModel):
    """An Index that can be charted, and the first and last dates it has a Level."""

    name: str
    start: dt.date
    end: dt.date
    uploaded: bool  # False for a built-in Index


class IndicesResponse(BaseModel):
    indices: list[IndexInfo]


class Series(BaseModel):
    name: str
    values: list[float]


class LevelsResponse(BaseModel):
    dates: list[dt.date]
    series: list[Series]


class DrawdownsResponse(BaseModel):
    """Drawdowns in %, at most 0, on the days of the Window; one per Strategy, in request order.

    The Benchmark is None when not asked for.
    """

    dates: list[dt.date]
    benchmark: Series | None
    strategies: list[Series]
    empty_reason: EmptyReason


class DrawdownPeriod(BaseModel):
    """From the peak to the trough of one Drawdown Episode."""

    start: dt.date
    end: dt.date


class DrawdownPeriodsResponse(BaseModel):
    """The Benchmark's deepest Drawdown Periods in the Window, in chronological order."""

    periods: list[DrawdownPeriod]


class BarsResponse(BaseModel):
    """Bar-chart data: one series for the Benchmark, then one per Strategy."""

    categories: list[str]
    series: list[Series]
    # A longer name for each category, shown on hover; the categories themselves when None.
    tooltip_titles: list[str] | None = None
    empty_reason: EmptyReason
