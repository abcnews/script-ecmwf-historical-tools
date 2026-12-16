// @ts-check
// historical/01.fetch.mjs
//
// Downloads ERA5 daily max 2 m temperature from the Copernicus CDS, one request per year, to
// <YEARLY_DIR>/era5-t2m-daymax-<YYYY>.nc (NetCDF, one band per day, Kelvin): the input for historical/02.split.mjs.
//
// Every year (1960-1991):  ./docker-run.sh historical 01.fetch
// One year:                ./docker-run.sh historical 01.fetch --year=1961
// A range:                 ./docker-run.sh historical 01.fetch --from=1970 --to=1975
//
// Needs CDS_API_KEY in .env (see .env.example), and the dataset licence accepted on its "Download" tab.
// Each year can take hours in the CDS queue. Finished years are skipped, so stop and re-run any time;
// the year in progress starts again from the beginning.

import { argv, fs } from "zx";
import { runPython } from "../lib/python.mjs";

// ---- Settings ----

/** Folder the yearly files are written to (env YEARLY_DIR). */
const YEARLY_DIR = process.env.YEARLY_DIR ?? "/data/yearly";

// 1960 and 1991 too: the 1961-1990 baselines average +/- 15 days, so Jan 1 and Dec 31 reach into them.
const DEFAULT_FIRST_YEAR = 1960;
const DEFAULT_LAST_YEAR = 1991;

const FIRST_YEAR = Number(argv.year ?? argv.from ?? DEFAULT_FIRST_YEAR);
const LAST_YEAR = Number(argv.year ?? argv.to ?? DEFAULT_LAST_YEAR);

const CDS_URL = "https://cds.climate.copernicus.eu/api";
const DATASET = "derived-era5-single-levels-daily-statistics";

/** Every month and day as two-digit strings. The CDS skips dates that don't exist (Feb 30 etc). */
const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"));
const DAYS = Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, "0"));

/**
 * The CDS request for one year: daily max of all 24 hourly values, over AEST (UTC+10) days,
 * on the global 0.25° grid with longitudes -180..180 (not ERA5's native 0..360).
 * @param {number} year
 */
const requestFor = (year) => ({
  product_type: "reanalysis",
  variable: ["2m_temperature"],
  year: String(year),
  month: MONTHS,
  day: DAYS,
  daily_statistic: "daily_maximum",
  time_zone: "utc+10:00",
  frequency: "1_hourly",
  area: [90, -180, -90, 180],
});

// ---- Checks ----

if (!process.env.CDS_API_KEY)
  throw new Error("CDS_API_KEY is not set: copy .env.example to .env and add your CDS token");
if (!Number.isInteger(FIRST_YEAR) || !Number.isInteger(LAST_YEAR) || FIRST_YEAR > LAST_YEAR)
  throw new Error(`Invalid years: ${FIRST_YEAR} to ${LAST_YEAR}`);

// ---- Main ----

await fs.ensureDir(YEARLY_DIR);

const years = Array.from({ length: LAST_YEAR - FIRST_YEAR + 1 }, (_, i) => FIRST_YEAR + i);

// One year at a time, never in parallel: ECMWF disables accounts that send requests in parallel.
for (const year of years) {
  const target = `${YEARLY_DIR}/era5-t2m-daymax-${year}.nc`;
  if (await fs.pathExists(target)) {
    console.log(`${year}: already downloaded`);
    continue;
  }

  console.log(`${year}: requesting from the CDS`);

  // The official client submits the request, waits in the queue, retries errors and downloads.
  // It reads the key from the environment itself, so the key never appears in a command line.
  // Downloads to .part (which 02.split.mjs ignores), so only a finished download gets the real name.
  await runPython(
    `
      import logging, os
      from ecmwf.datastores import Client

      logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")  # the client's progress, to stderr
      client = Client(url=options["url"], key=os.environ["CDS_API_KEY"])
      client.retrieve(options["dataset"], options["request"], options["target"])
    `,
    { url: CDS_URL, dataset: DATASET, request: requestFor(year), target: `${target}.part` },
  );
  await fs.move(`${target}.part`, target, { overwrite: true });

  console.log(`${year}: saved ${target}`);
}
