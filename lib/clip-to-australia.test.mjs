import assert from "node:assert/strict";
import { test } from "node:test";
import { alignToGrid, bboxOf } from "./clip-to-australia.mjs";

/** IFS 0.25° global grid: pixel edges at -180.125 and 90.125 (pixel centres on whole quarter degrees). */
const IFS_GEOTRANSFORM = /** @type {const} */ ([-180.125, 0.25, 0, 90.125, 0, -0.25]);

const assertClose = (/** @type {number[]} */ actual, /** @type {number[]} */ expected) =>
  actual.forEach((value, i) => assert.ok(Math.abs(value - expected[i]) < 1e-9, `${actual} != ${expected}`));

test("bboxOf: covers every geometry type, at any nesting depth", () => {
  const geojson = {
    type: "FeatureCollection",
    features: [
      { type: "Feature", geometry: { type: "Polygon", coordinates: [[[120, -30], [130, -20], [125, -35], [120, -30]]] } },
      {
        type: "Feature",
        geometry: { type: "MultiPolygon", coordinates: [[[[145, -43], [148, -40], [146, -42], [145, -43]]]] },
      },
      { type: "Feature", geometry: null },
    ],
  };
  assert.deepEqual(bboxOf(geojson), [120, -43, 148, -20]);
});

test("alignToGrid: grows outwards to whole source pixels", () => {
  assertClose(alignToGrid([112.9, -43.7, 153.7, -9.1], [...IFS_GEOTRANSFORM]), [112.875, -43.875, 153.875, -8.875]);
});

test("alignToGrid: an already aligned bbox is unchanged", () => {
  assertClose(alignToGrid([112.875, -43.875, 153.875, -8.875], [...IFS_GEOTRANSFORM]), [112.875, -43.875, 153.875, -8.875]);
});
