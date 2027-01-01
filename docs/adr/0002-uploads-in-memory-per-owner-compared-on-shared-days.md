# Uploaded Indices live in memory per Owner and are compared on Shared Days

Uploaded Indices are kept in the backend's memory, private to an Owner recognised by an anonymous cookie. Every chart uses only the Shared Days of its selected Indices, and only the backend works these out.

## Why

- **Memory is enough for a demo.** Uploads survive a page reload without needing a schema, files or cleanup. We considered storing them on disk, and keeping them in the browser and sending whole series with every request, which would have changed every analytics endpoint.
- **A cookie separates people without accounts.** Uploads are private, but nobody has to log in. It is not authentication: whoever has the cookie is the Owner.
- **Shared Days keep the analytics honest and simple.** Carrying the last Level forward would invent 0% returns and distort Performance Buckets. Leaving gaps in would make every calculation and chart handle missing Levels.

## Consequences

- Uploads are lost when the backend restarts, which `uvicorn --reload` does on every backend code change.
- The number of Owners with uploads is capped, so that memory has a ceiling: one more drops the uploads of the least recently active.
- The backend must run as a single process, since two would hold different uploads.
- Clearing cookies or switching browser makes a new Owner, who can't reach the old uploads.
- Adding a Strategy with a short history or gaps shortens the whole chart, and can change the Benchmark's Drawdown Periods.
- A chart's Levels are requested together, so they are no longer cached per Index.
- Storage and the way an Owner is recognised each sit behind one module, so a database or real login can replace either.
