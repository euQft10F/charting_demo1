# Performance Charting

Comparing the performance of one or more Strategies against a Benchmark over a chosen time window, through a fixed set of analytical charts.

## Series

**Index**:
A daily time series of financial index levels. Built-in Indices are synthetic and start at 100; uploaded ones belong to an Owner and can start at any Level.
_Avoid_: Ticker, asset, instrument

**Benchmark**:
The Index that performance is judged against; its drawdowns and returns define periods and buckets. Always shown in grey.
_Avoid_: Reference, base, index A

**Strategy**:
An Index being evaluated against the Benchmark. A chart compares one to five Strategies, each a different Index from the Benchmark and from each other. Each Strategy keeps one colour for as long as it stays selected; removing another Strategy never changes it.
_Avoid_: Portfolio, comparison, index B

**Level**:
The value of an Index on a given day, always above 0.
_Avoid_: Price, NAV

**Owner**:
The person an uploaded Index belongs to, and the only one who can see, chart or delete it. Built-in Indices have no Owner.
_Avoid_: User, account

**Shared Days**:
The days on which every Index selected on a chart has a Level. A chart uses only these; missing Levels are never filled in.
_Avoid_: Overlap, common dates, aligned dates

## Windows

**Window**:
The date range a chart covers. Unless Custom, it ends on the earliest of the selected Indices' last dates, which is after their latest Shared Day if a gap falls there. Chosen from a preset (1W, 1M, 3M, 1Y, 5Y, Max) or a custom date range.
_Avoid_: Period (reserved for Drawdown Period), range

**Lookback**:
How far a preset Window reaches back in calendar time from where it ends: 1W is the last week (five Daily Returns), 1M the last month, and so on. Max has no Lookback; it covers all the Shared Days.

**Custom Window**:
A Window with a user-chosen start and end date.

**Rebase**:
Rescaling every Index on the chart so their Level equals 100 on the first day of the Window.
_Avoid_: Normalise

## Measures

**Daily Return**:
The simple return of an Index from one Shared Day to the next. It spans more than one business day where a day is missing.

**Weekly Return**:
The simple return of an Index from its last Level in one calendar week to its last Level in the next. The first and last of a Window can cover a partial week.

**Monthly Return**:
The simple return of an Index from its last Level in one calendar month to its last Level in the next. The first and last of a Window can cover a partial month.

**Return Frequency**:
Whether the returns a chart ranks and averages are Daily, Weekly or Monthly Returns. Daily unless chosen otherwise.
_Avoid_: Granularity, resolution, interval

**Cumulative Difference**:
The running sum, from the start of the Window, of an Index's Daily Return minus the Reference's Daily Return. Each Index other than the Reference has its own.
_Avoid_: Relative return, excess return, spread

**Reference**:
The Index the Cumulative Differences are measured against: the Benchmark unless one of the Strategies is chosen.
_Avoid_: Base, baseline

**Drawdown**:
The percentage by which an Index's Level sits below its highest Level so far within the Window. Each Index has its own Drawdown.
_Avoid_: Underwater, DD

**Drawdown Episode**:
A stretch of the Benchmark from a peak Level until it regains that Level (or the Window ends). Its depth is the deepest Drawdown within it.

**Drawdown Period**:
The span from the peak to the trough of one of the N deepest Benchmark Drawdown Episodes in the Window, subject to two limits: it lasts at most 12 months (a longer Episode is cut at 12 months, ending at its deepest Drawdown within them), and at least 1 month passes between one Episode regaining its peak and the next Period's peak.
_Avoid_: Drawdown window, crash period

**Performance Bucket**:
One of five quantile groups (Worst, 2, 3, 4, Best) of the Window's days, weeks or months, ranked by the Benchmark's return at the chosen Return Frequency.
_Avoid_: Quintile, bin

## Charts

**Comparison Chart**:
The Levels of the Benchmark and Strategies over the Window, with every other Index's Cumulative Difference against the Reference.

**Drawdown Chart**:
The Drawdowns of the Benchmark and Strategies overlaid.

**Drawdown Periods Chart**:
The Levels of the Benchmark and Strategies with the Benchmark's Drawdown Periods highlighted.

**Performance Buckets Chart**:
The mean return, at the chosen Return Frequency, of each Index within each Performance Bucket.

**Drawdown Performance Chart**:
The return of each Index from start to end of each Drawdown Period.

**Axis Side**:
Which edge of a chart, Left or Right, its value axis sits on. One setting shared by all charts; Right by default.
_Avoid_: Y-axis position, price scale
