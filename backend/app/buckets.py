"""Performance Buckets: returns ranked into quantile groups by the Benchmark's return."""

from typing import Literal

import numpy as np
import pandas as pd

BUCKET_LABELS = ["Worst", "2", "3", "4", "Best"]

# Keep in step with RETURN_FREQUENCIES in frontend/src/lib/api.ts.
Frequency = Literal["daily", "weekly", "monthly"]
# The calendar period each Return Frequency groups business days into.
PERIOD_CODE: dict[Frequency, str] = {"daily": "D", "weekly": "W", "monthly": "M"}


def bucket_means(
    window: pd.DataFrame,
    benchmark: str,
    strategies: list[str],
    frequency: Frequency = "daily",
) -> list[list[float]]:
    """Mean return of the Benchmark and of each Strategy in each Performance Bucket.

    `window` holds the Levels of the days in the Window. The Levels used are the last one of each
    calendar period (day, week or month) plus the Window's first day, and a return runs from one
    of these Levels to the next, so the first and last periods can be partial. Returns are ranked
    by the Benchmark's (ties broken by date) and cut into five even groups, Worst first.

    Returns the means of the Benchmark, then of each Strategy in the order given, five values each;
    every list is empty when the Window holds fewer returns than buckets.
    """
    names = [benchmark, *strategies]
    empty: list[list[float]] = [[] for _ in names]
    if window.empty:
        return empty
    # Positional columns, so a Strategy that is also the Benchmark (or repeated) keeps its own.
    levels = window[names].set_axis(range(len(names)), axis=1)
    periods = pd.DatetimeIndex(window.index).to_period(PERIOD_CODE[frequency])
    last_of_period = np.append(periods[1:] != periods[:-1], True)
    first_day = np.arange(len(window)) == 0
    returns = levels[last_of_period | first_day].pct_change().dropna()
    if len(returns) < len(BUCKET_LABELS):
        return empty
    ranks = returns[0].rank(method="first")
    bucket = ((ranks - 1) * len(BUCKET_LABELS) // len(returns)).astype(int)
    means = returns.groupby(bucket).mean()
    return [means[c].tolist() for c in means.columns]
