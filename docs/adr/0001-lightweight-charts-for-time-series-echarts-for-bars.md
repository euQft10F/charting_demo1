# Lightweight Charts for time series, Apache ECharts for bar charts

The Comparison, Drawdown and Drawdown Periods charts use Lightweight Charts. The Performance Buckets and Drawdown Performance bar charts use Apache ECharts. Each chart is written for its one library: there is no switcher and no adapter layer.

We tried four libraries (Lightweight Charts, Recharts, Apache ECharts and Plotly.js) on all five charts behind a global switcher. That version, with a Compare libraries view and notes on every library's workarounds, is kept on the [`library-comparison`](https://github.com/euQft10F/charting_demo1/tree/library-comparison) branch.

## Why

- **Lightweight Charts gave the best time-series experience.** It is built for financial data: a business-day axis, crosshair value labels, last-value markers, smooth pan and zoom with the value axis refitting to the visible range, and the best performance at Max. The only workarounds on these charts are a custom autoscale to cap the Drawdown axis at 0 and a series primitive for the Drawdown Period bands.
- **Lightweight Charts was the wrong tool for bar charts.** It has no category axis, grouped bars or bar tooltip, so its bar charts needed stand-in times, a hand-drawn custom series and a React tooltip overlay.
- **ECharts handles bar charts natively.** It has a category axis, grouped bars and an HTML tooltip that can match the dashboard's card style. The only stand-in is a `markLine` for the 0 line.
- Recharts has no real time axis or zoom and slows down on long daily histories. Plotly.js is by far the heaviest bundle, and its tooltip can't be styled to match.

## Consequences

- There are two libraries to style. Both read their colours from `CHART_THEME` in `frontend/src/lib/colors.ts`.
- Bar tooltips (an ECharts HTML formatter) and time-series hover (a Lightweight Charts crosshair) behave differently by design.
- Moving a chart to the other library means rewriting it, since there is no shared props layer.
