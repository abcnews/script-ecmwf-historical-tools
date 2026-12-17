import assert from "node:assert/strict";
import { test } from "node:test";
import { eachLimit } from "./parallel.mjs";

const sleep = (/** @type {number} */ ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("eachLimit: runs every item, never more than the limit at once", async () => {
  let running = 0;
  let peak = 0;
  const done = [];
  await eachLimit([1, 2, 3, 4, 5, 6, 7], 3, async (item) => {
    running++;
    peak = Math.max(peak, running);
    await sleep(5);
    done.push(item);
    running--;
  });
  assert.equal(peak, 3);
  assert.deepEqual(done.toSorted(), [1, 2, 3, 4, 5, 6, 7]);
});

test("eachLimit: an empty list resolves straight away", async () => {
  await eachLimit([], 4, async () => assert.fail("worker should not run"));
});
