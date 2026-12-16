// @ts-check
// Clips a GeoTIFF to Australia (aus.json, EPSG:4326), keeping every pixel the outline touches.
// The output is a pure sub-grid of the input: no resampling and no half-pixel shifts.

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { $ } from "zx";

// ---- Settings ----

/** GeoJSON (EPSG:4326) to clip to. */
export const CUTLINE = fileURLToPath(new URL("../aus.json", import.meta.url));
const NODATA = -9999;
const ZSTD_LEVEL = 22;
const FLOAT_PREDICTOR = 3; // the floating-point predictor

/** @typedef {[minX: number, minY: number, maxX: number, maxY: number]} BBox */
/** @typedef {[number, number, number, number, number, number]} GeoTransform GDAL's [originX, pixelW, 0, originY, 0, -pixelH] (north-up) */
/** @typedef {number[] | Coordinates[]} Coordinates */
/**
 * The bits of GeoJSON we care about (FeatureCollection / Feature / GeometryCollection / bare geometry).
 * @typedef {{ type: string, features?: GeoJsonNode[], geometry?: GeoJsonNode | null, geometries?: GeoJsonNode[], coordinates?: Coordinates }} GeoJsonNode
 */

// ---- Bounding box ----

/**
 * Every geometry in a GeoJSON object.
 * @param {GeoJsonNode} node
 * @returns {GeoJsonNode[]}
 */
function geometriesOf(node) {
  switch (node.type) {
    case "FeatureCollection":
      return (node.features ?? []).flatMap(geometriesOf);
    case "Feature":
      return node.geometry ? geometriesOf(node.geometry) : [];
    case "GeometryCollection":
      return (node.geometries ?? []).flatMap(geometriesOf);
    default:
      return [node];
  }
}

/**
 * Flattens nested coordinate arrays of any depth into a list of [x, y, ...] positions.
 * @param {Coordinates} coords
 * @returns {number[][]}
 */
const positionsOf = (coords) =>
  typeof coords[0] === "number"
    ? [/** @type {number[]} */ (coords)]
    : /** @type {Coordinates[]} */ (coords).flatMap((c) => positionsOf(c));

/**
 * Uses reduce (not Math.min(...xs)) so huge coastlines can't blow the stack.
 * @param {GeoJsonNode} geojson
 * @returns {BBox}
 */
export const bboxOf = (geojson) =>
  geometriesOf(geojson)
    .flatMap((g) => (g.coordinates ? positionsOf(g.coordinates) : []))
    .reduce(
      (/** @type {BBox} */ [x0, y0, x1, y1], [x, y]) => [
        Math.min(x0, x),
        Math.min(y0, y),
        Math.max(x1, x),
        Math.max(y1, y),
      ],
      /** @type {BBox} */ ([Infinity, Infinity, -Infinity, -Infinity]),
    );

/**
 * Grows a bbox outwards to the source pixel grid, so the output is a pure sub-grid of
 * the source (no resampling, no half-pixel shifts) and nothing the bbox covers is cut off.
 * @param {BBox} bbox
 * @param {GeoTransform} geoTransform
 * @returns {BBox}
 */
export function alignToGrid([minX, minY, maxX, maxY], [x0, dx, , y0, , negDy]) {
  const dy = -negDy;
  return [
    x0 + Math.floor((minX - x0) / dx) * dx,
    y0 - Math.ceil((y0 - minY) / dy) * dy,
    x0 + Math.ceil((maxX - x0) / dx) * dx,
    y0 - Math.floor((y0 - maxY) / dy) * dy,
  ];
}

// ---- Clip ----

/**
 * Clips `input` to Australia, writing `outfile` (Float32, ZSTD).
 * CUTLINE_ALL_TOUCHED=TRUE keeps every pixel the outline touches (not just those whose centre is
 * inside it). The explicit, grid-aligned -te/-tr replace -crop_to_cutline, which would size the
 * output to the raw cutline bbox and resample onto a grid shifted relative to the source.
 * @param {{ input: string, outfile: string }} paths
 * @returns {Promise<string>} outfile
 */
export async function clipToAustralia({ input, outfile }) {
  // In series: gdalinfo first, then read the cutline, then warp.
  const { stdout } = await $({ verbose: false })`gdalinfo -json ${input}`;
  const { geoTransform } = /** @type {{ geoTransform: GeoTransform }} */ (JSON.parse(stdout));
  const geojson = /** @type {GeoJsonNode} */ (JSON.parse(await readFile(CUTLINE, "utf8")));
  const extent = alignToGrid(bboxOf(geojson), geoTransform);

  const creationOptions = [
    "COMPRESS=ZSTD",
    `ZSTD_LEVEL=${ZSTD_LEVEL}`,
    `PREDICTOR=${FLOAT_PREDICTOR}`,
    "TILED=YES",
  ].flatMap((option) => ["-co", option]);

  await $`gdalwarp -overwrite -cutline ${CUTLINE} -wo CUTLINE_ALL_TOUCHED=TRUE -te ${extent.map(String)} -tr ${geoTransform[1]} ${-geoTransform[5]} -dstnodata ${NODATA} -ot Float32 ${creationOptions} ${input} ${outfile}`;
  return outfile;
}
