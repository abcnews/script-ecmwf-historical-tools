// @ts-check
// forecast/04.cleanup.mjs
//
// Deletes every downloaded GRIB (the whole <GRIB_DIR>), including any half-finished .part downloads,
// once forecast/02.process.mjs has turned them into GeoTIFFs. The old service deleted its working
// folder after every day, success or failure, so GRIBs never piled up on disk; run this after
// 02.process to do the same.
//
// Run:  ./docker-run.sh forecast 04.cleanup

import { fs } from "zx";

/** Downloaded GRIBs, as written by 01.download.mjs (env GRIB_DIR). */
const GRIB_DIR = process.env.GRIB_DIR ?? "/data/forecast/grib";

const dayFolders = (await fs.pathExists(GRIB_DIR)) ? await fs.readdir(GRIB_DIR) : [];
await fs.remove(GRIB_DIR);
console.log(`Deleted ${GRIB_DIR} (${dayFolders.length} day folders)`);
