import assert from "node:assert/strict";
import { test } from "node:test";
import { candidateCycles, cycleParts, dayWindow, forecastDays, stepsByParam } from "./forecast-days.mjs";

// 15:00 AEST on 2026-12-16
const NOW = Date.parse("2026-12-16T05:00:00Z");
const iso = (/** @type {number} */ ms) => new Date(ms).toISOString().slice(0, 16);

test("dayWindow: today is 8 model times, 01:00 to 22:00 AEST", () => {
  const { label, validTimes } = dayWindow(NOW, 0);
  assert.equal(label, "2026-12-16");
  assert.deepEqual(validTimes.map(iso), [
    "2026-12-15T15:00",
    "2026-12-15T18:00",
    "2026-12-15T21:00",
    "2026-12-16T00:00",
    "2026-12-16T03:00",
    "2026-12-16T06:00",
    "2026-12-16T09:00",
    "2026-12-16T12:00",
  ]);
});

test("dayWindow: just after AEST midnight is already the next day", () => {
  assert.equal(dayWindow(Date.parse("2026-12-16T14:30:00Z"), 0).label, "2026-12-17");
});

test("forecastDays: daily run is yesterday to 6 days ahead", () => {
  const labels = forecastDays({ nowMs: NOW }).map((day) => day.label);
  assert.equal(labels.length, 8);
  assert.equal(labels[0], "2026-12-15");
  assert.equal(labels.at(-1), "2026-12-22");
});

test("forecastDays: backfill runs from BACKFILL_FROM to the day before the daily window", () => {
  const labels = forecastDays({ nowMs: NOW, backfill: true }).map((day) => day.label);
  assert.equal(labels[0], "2024-12-01");
  assert.equal(labels.at(-1), "2026-12-14");
});

test("forecastDays: backfill with from and to", () => {
  const labels = forecastDays({ nowMs: NOW, backfill: true, from: "2025-01-30", to: "2025-02-02" }).map(
    (day) => day.label,
  );
  assert.deepEqual(labels, ["2025-01-30", "2025-01-31", "2025-02-01", "2025-02-02"]);
});

test("forecastDays: invalid date throws", () => {
  assert.throws(() => forecastDays({ nowMs: NOW, backfill: true, from: "nope" }), /Invalid date/);
});

test("candidateCycles: future day starts from the latest cycle before now", () => {
  const cycles = candidateCycles(NOW, dayWindow(NOW, 3).validTimes).map(iso);
  assert.deepEqual(cycles, [
    "2026-12-16T00:00",
    "2026-12-15T18:00",
    "2026-12-15T12:00",
    "2026-12-15T06:00",
    "2026-12-15T00:00",
  ]);
});

test("candidateCycles: past day starts from the cycle at or before the day began", () => {
  const cycles = candidateCycles(NOW, dayWindow(NOW, -1).validTimes).map(iso);
  // Yesterday's first valid time is 2026-12-14T15:00Z
  assert.equal(cycles[0], "2026-12-14T12:00");
});

test("cycleParts", () => {
  assert.deepEqual(cycleParts(Date.parse("2026-10-12T06:00:00Z")), { ymd: "20261012", cc: "06" });
});

test("stepsByParam: near day is all mx2t3", () => {
  const cycle = Date.parse("2026-12-15T12:00:00Z");
  assert.deepEqual(stepsByParam(cycle, dayWindow(NOW, 0).validTimes), [
    { param: "mx2t3", steps: [3, 6, 9, 12, 15, 18, 21, 24] },
  ]);
});

test("stepsByParam: day crossing step 144 uses mx2t3 then 6-hourly mx2t6", () => {
  const cycle = Date.parse("2026-12-16T00:00:00Z");
  // Day 6 (2026-12-22 AEST) starts at 2026-12-21T15:00Z, step 135 of the 00Z cycle
  assert.deepEqual(stepsByParam(cycle, dayWindow(NOW, 6).validTimes), [
    { param: "mx2t3", steps: [135, 138, 141, 144] },
    { param: "mx2t6", steps: [150, 156] },
  ]);
});

test("stepsByParam: day beyond step 144 is all mx2t6", () => {
  const cycle = Date.parse("2026-12-15T12:00:00Z");
  assert.deepEqual(stepsByParam(cycle, dayWindow(NOW, 6).validTimes), [
    { param: "mx2t6", steps: [150, 156, 162, 168] },
  ]);
});
