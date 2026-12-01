"""Drawdowns and Drawdown Periods: how far Indices sit below their peaks, and the deepest spans."""

from typing import NamedTuple

import pandas as pd

from app.schemas import DrawdownPeriod


def drawdown(values: pd.Series) -> pd.Series:
    """Drawdown in %: Level over its running maximum so far, minus 1."""
    return (values / values.cummax() - 1) * 100


MAX_PERIOD = pd.DateOffset(months=12)
"""The longest a Drawdown Period lasts, peak to trough; a longer Episode is cut here."""

MIN_GAP = pd.DateOffset(months=1)
"""The least time between one Episode regaining its peak and the next Drawdown Period's peak."""


class Episode(NamedTuple):
    """An Episode cut at MAX_PERIOD; `depth` is its deepest Drawdown, on the `trough` day."""

    peak: pd.Timestamp
    trough: pd.Timestamp
    depth: float
    recovery: pd.Timestamp | None  # None while still under water on the last day


def spaced_apart(a: Episode, b: Episode) -> bool:
    """Whether the later peak comes at least MIN_GAP after the earlier episode's recovery."""
    first, second = (a, b) if a.peak < b.peak else (b, a)
    return first.recovery is not None and second.peak >= first.recovery + MIN_GAP


def drawdown_episodes(values: pd.Series) -> list[Episode]:
    """The Drawdown Episodes of the Window, in chronological order.

    An episode starts at a peak, the last day at 0 Drawdown, and lasts while the Level stays below
    it; an episode still under water on the last day counts. Only the first MAX_PERIOD of an episode
    counts: its trough is the deepest Drawdown within it.
    """
    dd = drawdown(values)
    at_peak = dd == 0
    underwater = dd[~at_peak]
    if underwater.empty:
        return []
    peak_dates = dd.index[at_peak]
    # Each day at 0 opens a new episode number, which the under-water days after it share: episode e
    # peaks on the e-th day at 0 and is recovered on the next one.
    episode = at_peak.cumsum()[underwater.index]
    in_reach = underwater.index <= peak_dates[episode.to_numpy() - 1] + MAX_PERIOD
    underwater, episode = underwater[in_reach], episode[in_reach]
    by_episode = underwater.groupby(episode)
    depths, troughs = by_episode.min(), by_episode.idxmin()
    return [
        Episode(
            peak=peak_dates[e - 1],
            trough=troughs[e],
            depth=depths[e],
            recovery=peak_dates[e] if e < len(peak_dates) else None,
        )
        for e in depths.index
    ]


def deepest_drawdown_periods(values: pd.Series, n: int) -> list[DrawdownPeriod]:
    """Peak-to-trough spans of the n deepest Drawdown Episodes, in chronological order.

    Deepest first (the earlier of two equally deep), an episode is taken unless its peak comes less
    than MIN_GAP after the recovery of one already taken, or the other way round.
    """
    chosen: list[Episode] = []
    for candidate in sorted(drawdown_episodes(values), key=lambda ep: ep.depth):
        if len(chosen) == n:
            break
        if all(spaced_apart(candidate, taken) for taken in chosen):
            chosen.append(candidate)
    chosen.sort(key=lambda ep: ep.peak)
    return [DrawdownPeriod(start=ep.peak.date(), end=ep.trough.date()) for ep in chosen]
