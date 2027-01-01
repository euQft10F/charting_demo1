import datetime as dt
import math
from collections import Counter
from itertools import pairwise
from typing import Literal

from pydantic import BaseModel, field_validator, model_validator

from app.uploads import name_key, quoted

# Why there is nothing, or nothing worth drawing, to show: the selected Indices have no Shared Days,
# or the Window holds fewer than two of them. None otherwise.
EmptyReason = Literal["no_shared_days", "too_few_days"] | None

# The most Strategies one chart compares against its Benchmark (keep in step with the frontend's).
MAX_STRATEGIES = 5
# Keep in step with MAX_LEVELS in frontend/src/lib/upload-draft.ts.
MAX_LEVELS = 20_000
# As many as one chart compares: a Benchmark and its Strategies.
MAX_INDICES_PER_UPLOAD = 1 + MAX_STRATEGIES


class IndexInfo(BaseModel):
    """An Index that can be charted, and the first and last dates it has a Level."""

    name: str
    start: dt.date
    end: dt.date
    uploaded: bool  # False for a built-in Index
    # Changes when the name comes to stand for other data; None for a built-in Index.
    revision: str | None


class IndicesResponse(BaseModel):
    indices: list[IndexInfo]


class UploadIndex(BaseModel):
    """One Index to upload: its name, and a Level for each of its dates, in any order."""

    name: str
    dates: list[dt.date]
    values: list[float | None]  # None is rejected, with the date it is on

    @field_validator("name")
    @classmethod
    def has_a_name(cls, name: str) -> str:
        if not name.strip():
            raise ValueError("Every Index needs a name.")
        try:
            name.encode()
        except UnicodeEncodeError:
            # Not named: the message couldn't be sent either.
            raise ValueError("An Index’s name has characters that can’t be stored.") from None
        return name.strip()

    @model_validator(mode="after")
    def has_usable_levels(self) -> UploadIndex:
        index = quoted([self.name])
        if len(self.dates) != len(self.values):
            raise ValueError(f"{index} has {len(self.dates)} dates but {len(self.values)} Levels.")
        if len(self.dates) < 2:
            raise ValueError(f"{index} needs at least 2 Levels.")
        if len(self.dates) > MAX_LEVELS:
            raise ValueError(
                f"{index} has {len(self.dates):,} Levels; an Index can have at most {MAX_LEVELS:,}."
            )
        for date, value in zip(self.dates, self.values, strict=True):
            if value is None or math.isnan(value):
                raise ValueError(f"{index} has no Level on {date}.")
            if math.isinf(value):
                raise ValueError(f"{index} has an infinite Level on {date}.")
            if value <= 0:
                raise ValueError(
                    f"{index} has a Level of {value:g} on {date}; Levels must be above 0."
                )
        for earlier, later in pairwise(sorted(self.dates)):
            if earlier == later:
                raise ValueError(f"{index} has {later} twice.")
        return self


class UploadRequest(BaseModel):
    """The Indices of one upload, stored together or not at all."""

    indices: list[UploadIndex]

    @field_validator("indices")
    @classmethod
    def can_be_told_apart(cls, indices: list[UploadIndex]) -> list[UploadIndex]:
        if not indices:
            raise ValueError("There are no Indices to upload.")
        if len(indices) > MAX_INDICES_PER_UPLOAD:
            raise ValueError(
                f"An upload can hold at most {MAX_INDICES_PER_UPLOAD} Indices; "
                f"this one has {len(indices)}."
            )
        counts = Counter(name_key(i.name) for i in indices)
        # One spelling of each repeated name, the last.
        repeated = {name_key(i.name): i.name for i in indices if counts[name_key(i.name)] > 1}
        if repeated:
            raise ValueError(f"Names are used more than once: {quoted(repeated.values())}.")
        return indices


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
