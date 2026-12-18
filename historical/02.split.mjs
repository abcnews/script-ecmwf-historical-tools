// @ts-check
// Splits yearly ERA5 netCDF files into one GeoTIFF per day: <DAILY_DIR>/<year>/<date>.tif
//
// Past years must be complete (Jan 1 to Dec 31). The current calendar year may be a
// partial, year-to-date file: the days it contains are split, and re-running the script
// later picks up any days added since.
//
// Every year:  ./docker-run.sh historical 02.split
// One year:    ./docker-run.sh historical 02.split --year=1961

import { $, argv, fs, glob } from "zx";

// ---- Settings ----

/** Folder holding the yearly files, named ...<YYYY>.nc (env YEARLY_DIR). */
const YEARLY_DIR = process.env.YEARLY_DIR ?? "/data/yearly";

/** Folder the daily files are written to (env DAILY_DIR). */
const DAILY_DIR = process.env.DAILY_DIR ?? "/data/daily";

const VARIABLE_NAME = "t2m"; // netCDF variable to extract (2 m temperature, Kelvin)
const MAX_PARALLEL_JOBS = 8; // gdal_translate processes running at once

/** The calendar year still in progress (UTC). Only this year's file may be partial. */
const CURRENT_YEAR = new Date().getUTCFullYear();

/** Glob for the year part of a filename: --year, or any 4 digits. */
const YEAR_GLOB = argv.year ? String(argv.year) : "[0-9][0-9][0-9][0-9]";

// ---- What we look for in `gdalinfo` output ----

// The time axis units line, e.g. "valid_time#units=days since 1961-01-01"
// Captures: [1] time unit ("days"), [2] epoch date ("1961-01-01")
const TIME_UNITS_PATTERN = /valid_time#units=(\w+) since (\d{4}-\d\d-\d\d)/;

// One line per band with that band's time coordinate, e.g. "NETCDF_DIM_valid_time=364"
// This is the real time value. The band number is only GDAL's 1-based position.
const BAND_TIME_PATTERN = /NETCDF_DIM_valid_time=(-?[\d.]+)/g;

// Milliseconds per time unit, to turn (epoch + value * unit) into a date
/** @type {Record<string, number>} */
const MS_PER_TIME_UNIT = {
  days: 86_400_000,
  hours: 3_600_000,
  minutes: 60_000,
  seconds: 1_000,
};
const MS_PER_DAY = MS_PER_TIME_UNIT.days;

// ---- Helpers ----

/**
 * Read the time axis from `gdalinfo` text: the unit, the epoch, and each band's raw time value.
 * @param {string} gdalInfoText
 * @param {string} yearlyFile used in error messages only
 */
function readTimeAxis(gdalInfoText, yearlyFile) {
  const unitsMatch = gdalInfoText.match(TIME_UNITS_PATTERN);
  if (!unitsMatch)
    throw new Error(`${yearlyFile}: no valid_time units line found`);

  const [, timeUnit, epochDate] = unitsMatch;
  const msPerUnit = MS_PER_TIME_UNIT[timeUnit];
  if (!msPerUnit)
    throw new Error(`${yearlyFile}: unhandled time unit "${timeUnit}"`);

  const bandTimeValues = [...gdalInfoText.matchAll(BAND_TIME_PATTERN)].map(
    (match) => Number(match[1]),
  );
  return { timeUnit, epochDate, msPerUnit, bandTimeValues };
}

/**
 * Write one band of the netCDF to a GeoTIFF. The caller decides whether it's needed.
 * @param {string} subdatasetName GDAL name, e.g. "NETCDF:era5-t2m-daymax-1961.nc:t2m"
 * @param {number} bandNumber 1-based band position (GDAL numbering)
 * @param {string} outputPath final .tif path
 */
async function extractDay(subdatasetName, bandNumber, outputPath) {
  // Write to a temp name, then rename, so an interrupted run never leaves a half-written .tif
  const tempPath = `${outputPath}.tmp`;
  await $`gdal_translate -q -of GTiff -b ${bandNumber} -co COMPRESS=DEFLATE -co PREDICTOR=3 ${subdatasetName} ${tempPath}`;
  await fs.move(tempPath, outputPath);
}

// ---- Main ----

$.verbose = false;

const yearlyFiles = await glob(`${YEARLY_DIR}/*${YEAR_GLOB}.nc`);
if (yearlyFiles.length === 0)
  throw new Error(`No yearly files in ${YEARLY_DIR}${argv.year ? ` for ${argv.year}` : ""}. Run historical 01.fetch first`);

for (const yearlyFile of yearlyFiles) {
  const year = Number(yearlyFile.match(/(\d{4})\.nc$/)?.[1]);
  if (!year)
    throw new Error(`${yearlyFile}: can't find a year in the filename`);

  // 365 or 366 days in this calendar year
  const expectedDayCount =
    (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / MS_PER_DAY;

  // If every day already exists, skip the year without even opening the netCDF
  // (*.tif doesn't match leftover *.tif.tmp files from an interrupted run)
  // A year still in progress never reaches the full count, so it is always opened
  // to check whether new days have been added to the file.
  const yearDir = `${DAILY_DIR}/${year}`;
  const existingDayCount = (await glob(`${yearDir}/*.tif`)).length;
  if (existingDayCount === expectedDayCount) {
    console.log(
      `${year}: all ${expectedDayCount} days already exist, skipping`,
    );
    continue;
  }

  const subdatasetName = `NETCDF:${yearlyFile}:${VARIABLE_NAME}`;
  const gdalInfoText = (await $`gdalinfo ${subdatasetName}`).stdout;

  // Work out the real calendar date of every band from the time axis
  const { timeUnit, epochDate, msPerUnit, bandTimeValues } = readTimeAxis(
    gdalInfoText,
    yearlyFile,
  );
  const epochMs = Date.parse(epochDate); // a date-only ISO string parses as UTC
  const bandDates = bandTimeValues.map((value) =>
    new Date(epochMs + value * msPerUnit).toISOString().slice(0, 10),
  );

  const bandCount = bandDates.length;
  const firstDate = bandDates[0];
  const lastDate = bandDates[bandCount - 1];
  console.log(
    `${year}: ${bandCount} bands | time units: ${timeUnit} since ${epochDate} | ` +
      `raw time ${bandTimeValues[0]}..${bandTimeValues[bandCount - 1]} | dates ${firstDate}..${lastDate}`,
  );

  // Sanity check: one band per day, starting Jan 1, with no gaps or duplicates.
  // - A past year must have every day (365 or 366 bands, ending Dec 31).
  // - The current year may be partial: Jan 1 up to the latest day available so far.
  const startsOnJan1 = firstDate === `${year}-01-01`;
  const isConsecutive = bandDates.every(
    (date, index) =>
      index === 0 ||
      Date.parse(date) - Date.parse(bandDates[index - 1]) === MS_PER_DAY,
  );
  const isFullYear = bandCount === expectedDayCount;
  const isPartialYear =
    year === CURRENT_YEAR && bandCount > 0 && bandCount < expectedDayCount;
  if (!startsOnJan1 || !isConsecutive || !(isFullYear || isPartialYear)) {
    const expected =
      year === CURRENT_YEAR
        ? `consecutive days from ${year}-01-01 (at most ${expectedDayCount})`
        : `all ${expectedDayCount} days ${year}-01-01..${year}-12-31`;
    throw new Error(
      `${yearlyFile}: expected ${expected}, found ${bandCount} bands ${firstDate}..${lastDate}`,
    );
  }
  if (isPartialYear) {
    console.log(
      `${year}: partial year, ${bandCount} of ${expectedDayCount} days so far (through ${lastDate})`,
    );
  }

  await fs.ensureDir(yearDir);

  // Pair each day with its band, then keep only days whose output file doesn't exist yet
  const allDays = bandDates.map((date, index) => ({
    bandNumber: index + 1, // bands are numbered from 1
    outputPath: `${yearDir}/${date}.tif`,
  }));
  const alreadyExists = await Promise.all(
    allDays.map((day) => fs.pathExists(day.outputPath)),
  );
  const missingDays = allDays.filter((_, index) => !alreadyExists[index]);
  console.log(
    `${year}: ${bandCount - missingDays.length} already exist, ${missingDays.length} to extract`,
  );

  // Extract MAX_PARALLEL_JOBS missing days at a time
  for (
    let batchStart = 0;
    batchStart < missingDays.length;
    batchStart += MAX_PARALLEL_JOBS
  ) {
    const batch = missingDays.slice(batchStart, batchStart + MAX_PARALLEL_JOBS);
    await Promise.all(
      batch.map((day) =>
        extractDay(subdatasetName, day.bandNumber, day.outputPath),
      ),
    );
  }
}
