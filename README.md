# Job board starter

A small job board for an insiderOne work sample. It is made up: the jobs and
companies are not real.

## Run it

You need Node 20 or newer. There are no packages to install.

```
npm start      # then open http://localhost:3000
npm test       # runs the tests in test/
```

## What is here

- `server.js`: the web server. `GET /api/jobs?q=` lists jobs, `GET /` serves the page, and the saved-jobs API (below).
- `lib/jobs.js`: reading and searching the jobs. Pure functions.
- `lib/saved.js`: saved-jobs logic (add, remove, join with jobs). Pure functions, no I/O.
- `lib/savedStore.js`: reads and writes `data/saved.json`.
- `jobs.json`: the jobs.
- `public/`: the page and its script.
- `test/`: tests, using Node's built-in test runner.

## Your task

See the work sample brief on insiderOne: add saved jobs (save, list, remove),
with tests, and add a short section to this README about what you built.

## Saved jobs (what I built)

Each job has a **Save** button. Saved jobs appear in a **Saved jobs** list on the
same page, each with a **Remove** button. They live in `data/saved.json` on the
server, so they survive a page reload and a server restart.

| Request | Result |
| --- | --- |
| `GET /api/saved` | `200` with the saved jobs (full job objects), in the order saved |
| `POST /api/saved` `{ "jobId": "j1" }` | `201` when newly saved, `200` if it was already saved (still one copy) |
| `DELETE /api/saved/:jobId` | `204` when removed |

Errors are JSON like `{ "error": "..." }`: `400` for a missing or non-string
`jobId` or invalid JSON, `404` for an unknown job id (POST) or a job that is not
saved (DELETE), `405` for a wrong method, `413` for a body over 10 KB.

Design choices:

- The file stores only job ids, not copies of jobs. The list is joined with
  `jobs.json` on read, so edits to a job show up and an id whose job was removed
  is quietly left out.
- Writes go to a temp file and are renamed into place, and they run one at a time,
  so two overlapping saves cannot lose one, and a crash cannot leave half a file.
- A corrupt `data/saved.json` is treated as empty instead of crashing the server.
- Logic is in `lib/saved.js` with no I/O, so it is tested directly. The API tests
  start the real server on a random port with a temporary data file, so they never
  touch `data/saved.json`.

Tests: `npm test` runs 23 tests, covering the pure logic, saving twice, unknown
and invalid ids, removal, persistence across a restart, a corrupt file, and
overlapping saves.

## What could I do with more time

Adding proper ProstgreSQL database with drizzly-orm which allows faster quaries.
And User Authentication.