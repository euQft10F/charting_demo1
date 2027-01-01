# Performance Charting demo

A prototype dashboard comparing one to five Strategies against a Benchmark over a chosen Window, using synthetic Index data. You can also upload Indices of your own, though for now the charts don't use them. Domain terms are defined in [GLOSSARY.md](GLOSSARY.md); the full spec is GitHub issue #1.

- `backend/`: FastAPI (Python 3.14, uv). Generates the synthetic Indices in memory at startup and serves the analytics.
- `frontend/`: React 19 + TypeScript + Vite + shadcn/ui. Lightweight Charts draws the time-series charts and Apache ECharts the bar charts; why is in [docs/adr/0001-lightweight-charts-for-time-series-echarts-for-bars.md](docs/adr/0001-lightweight-charts-for-time-series-echarts-for-bars.md). The Vite dev server proxies `/api` to the backend.

## Running

Start the backend (port 8000):

```sh
cd backend
uv sync
uv run uvicorn app.main:app --reload --port 8000
```

In another terminal, start the frontend (port 5173):

```sh
cd frontend
npm install
npm run dev
```

Then open http://localhost:5173.

## Uploading Indices

The last card on the page takes CSV files or a table pasted from Excel, with dates in the first column and one Index in each other column. Dates can be in numbers or with an English month name, such as `2024-01-02`, `02/01/2024`, `02-Jan-24` or `Jan 2, 2024`. Name the columns, pick which is the Benchmark and which are Strategies, and submit. Files to try are in `frontend/public/samples/`.

Submitting is a mock for now: nothing is sent to the backend. `frontend/src/lib/submit-upload.ts` is the function to replace.

## Checks

Backend:

```sh
cd backend
uv run pytest
uv run ruff check . && uv run ruff format --check .
uv run ty check
```

Frontend:

```sh
cd frontend
npm run typecheck
npm run lint
npm test
```
