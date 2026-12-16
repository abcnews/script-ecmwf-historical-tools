# Architecture

How this repo is laid out, and the rules for adding to it. Keep code minimal and flat: a step should read top to bottom.

## Layout

- `historical/`: ERA5 download, daily files and 1961-1990 baselines
- `forecast/`: IFS open-data forecasts, downloaded and turned into GeoTIFFs, and their anomalies against the historical baselines
- `model-bias/`: one-off comparison of forecasts with ERA5 observations
- `lib/`: helpers shared by steps, with their tests (`*.test.mjs`). Not runnable
- `data/`: inputs and outputs, mounted at `/data` in the container. Not committed
- `aus.json`: Australia outline, used by `lib/clip-to-australia.mjs`
- `docker-run.sh`, `Dockerfile`: run any step in the image

One folder per pipeline. Each step is one script, numbered in run order with two digits (`01.download.mjs`, `02.process.mjs`). A script that runs once and has no order stays unnumbered (`model-bias/model-bias-adjustment.mjs`).

## Running

`./docker-run.sh <folder> <script> [arguments]` runs `<folder>/<script>` in the image. The arguments mirror the file system, so a new script or folder needs no change to `docker-run.sh`, `Dockerfile` or `.dockerignore`.

- `.mjs` runs with `node`, `.py` with `python3`. The extension is optional
- `--init` puts a small init process at PID 1, so Ctrl-C stops the container
- Runs as the host user, never root, so files in `data/` belong to them
- Passes `.env` to the container if it exists (keys such as `CDS_API_KEY`). `.env` is in `.gitignore` and `.dockerignore`, so it never reaches git or the image
- `Dockerfile` copies the whole repo; `.dockerignore` lists what to leave out, not what to keep

## Steps

- **Talk through files.** A step reads the previous step's output from `/data` and writes its own. Steps never import each other
- **Settings at the top.** Paths default to `/data/...` and can be overridden with an environment variable (`GRIB_DIR`, `DAILY_DIR`, ...)
- **Skip finished work.** Re-running continues after an interruption. The exception is the daily forecast window, which always rebuilds because the forecast changes
- **Never leave half-written files.** Write to `.part` or `.partial`, then rename
- **One bad day doesn't stop the run.** Collect failures, print a summary at the end, and exit 1
- **Run in series where the source needs it.** The CDS disables accounts that send requests in parallel
- **Repetition over abstraction.** Logic that differs between pipelines (such as banding) stays in the step, even if it looks similar elsewhere. Move code to `lib/` only when two steps share it or it needs tests

## Code style

- Flat code with early returns. Avoid deep nesting
- Native array methods (`map`, `filter`, `flatMap`, `reduce`). Use `for ... of` only for work that must run in series
- `Promise.all` for parallel work, `.catch()` or `.then(ok, fail)` instead of large `try` blocks
- Destructure arguments and values, with clear names
- `// @ts-check` and JSDoc types. Comment why, not what
- Break scripts into sections with `// ---- Heading ----`
- Australian English in names and docs
- zx `$` for shell commands. It quotes arguments, including arrays

## Python: `lib/python.mjs`

Use Python only for ECMWF's Python clients, which have no Node equivalent:

- `ecmwf-datastores-client` (ERA5 from the Copernicus CDS): `historical/01.fetch.mjs`
- `ecmwf-opendata` (IFS forecasts): `forecast/01.download.mjs`

Both are installed in a venv at `/opt/venv`, first on the `PATH`.

`runPython(code, options)` runs a short Python snippet written inline in the Node script:

- The snippet can be indented to match the JS around it. The indentation every line shares is removed
- `options` is a dict in Python. Values go in as a separate JSON argument, never into the code, so quoting can't break it
- `json` and `sys` are imported
- `print()` and library notices show live in the console (stdout is pointed at stderr)
- Nothing is returned. Success or failure is the exit code: it throws if Python exits non-zero, with the traceback in the error. A snippet that needs to hand back data writes a file
- Keep snippets to a few lines. A snippet that grows should become its own `.py` step

```js
await runPython(
  `
    from ecmwf.opendata import Client
    source = options.pop("source")
    Client(source=source).retrieve(**options)
  `,
  { source: "google", date, time, step: steps, param: "mx2t3", target },
);
```

## Data sources

- **ECMWF open data** (`ecmwf-opendata`, `source="google"`): the Google copy keeps past forecasts. It rejects requests with several byte ranges, so request one parameter at a time: each file then needs a single range. AWS throttles parallel requests
- **Copernicus CDS** (`ecmwf-datastores-client`): needs `CDS_API_KEY` and the dataset licence accepted. Requests queue for minutes to hours. One at a time

## Testing

- `npm test` runs `node:test` on `lib/` (needs Node and `python3` on the host)
- Keep date, cycle and grid maths in pure functions in `lib/`, so it can be tested without GDAL or the network
- Steps that call GDAL or download data are checked by running them in Docker on a few days

## Adding a step

1. Put the script in its pipeline folder, numbered in run order
2. Follow the step rules above: settings at the top, `/data` paths, skip finished work, `.part` files
3. Put shared or testable logic in `lib/`, with a test
4. Add a row to the README's table for that pipeline: the command and what it produces
