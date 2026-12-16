// Tests for runPython. Needs python3 on the PATH. Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { runPython } from "./python.mjs";

test("indented snippet with nested blocks runs and returns the last JSON line", async () => {
  const result = await runPython(
    `
      total = 0
      for value in options["values"]:
          if value > 1:
              total += value
      print("other output before the result")
      print(json.dumps({"total": total}))
    `,
    { values: [1, 2, 3] },
  );
  assert.deepEqual(result, { total: 5 });
});

test("options with quotes pass through unchanged", async () => {
  const awkward = `it's "quoted" \\ and $dollar`;
  const result = await runPython(`print(json.dumps(options["text"]))`, { text: awkward });
  assert.equal(result, awkward);
});

test("returns null when nothing is printed", async () => {
  assert.equal(await runPython(`x = 1`), null);
});

test("throws when Python fails", async () => {
  await assert.rejects(runPython(`raise ValueError("boom")`), /boom/);
});
