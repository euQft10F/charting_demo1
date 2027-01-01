# Performance Charting demo

A prototype dashboard comparing one to five Strategies against a Benchmark over a chosen Window, using synthetic Index data. You can also upload Indices of your own and chart them beside the synthetic ones. Domain terms are defined in [GLOSSARY.md](GLOSSARY.md); the full spec is GitHub issue #1.

- `backend/`: FastAPI (Python 3.14, uv). Generates the synthetic Indices in memory at startup, keeps uploaded ones in memory too, and serves the analytics.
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

Submitting stores the Indices in the backend, and every chart then offers them as a Benchmark or a Strategy. The charts don't change until you press **Show in charts**, which puts the upload into all five in the roles you picked. Levels must be above 0, and no name can be one that a built-in Index or an earlier upload of yours has. Each chart compares its selected Indices only on the dates they all share.

The uploader card lists your uploads with their dates, and each can be deleted, which frees its name. A chart that was using a deleted Index falls back to a valid selection.

So that the backend's memory can't grow without end, an Index can have at most 20,000 Levels, one upload at most 6 Indices, and you can keep at most 10 uploaded Indices. At most 50 people can have uploads at once: when another one uploads, the uploads of whoever has been away longest are dropped.

Uploads are private to your browser, which an anonymous cookie identifies; there are no accounts. **They are kept in the backend's memory, so they are lost when it restarts**, which `--reload` does on every change to the backend's code. For the same reason the backend must run as a single process. Why: [docs/adr/0002-uploads-in-memory-per-owner-compared-on-shared-days.md](docs/adr/0002-uploads-in-memory-per-owner-compared-on-shared-days.md).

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
npm run check   # typecheck, lint, doctor and test, stopping at the first failure
```

`npm run lint` runs [oxlint](https://oxc.rs/docs/guide/usage/linter) with type-aware rules (`frontend/.oxlintrc.json`), and `npm run doctor` runs [react-doctor](https://react.doctor) (`frontend/doctor.config.json`). Warnings fail both. Security rules are turned off in both. react-doctor's telemetry, online score and dependency scan are turned off, as each sends data to an outside service. Neither checks the shadcn-generated `src/components/ui/`.
