// Tests for runPython. Needs python3 on the PATH. Run: npm test
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { runPython } from "./python.mjs";

test("indented snippet with nested blocks runs, with options", async () => {
  await runPython(
    `
      total = 0
      for value in options["values"]:
          if value > 1:
              total += value
      if total != 5:
          raise ValueError(f"expected 5, got {total}")
    `,
    { values: [1, 2, 3] },
  );
});

test("options with quotes pass through unchanged", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "python-test-"));
  const awkward = `it's "quoted" \\ and $dollar`;
  await runPython(`open(options["file"], "w").write(options["text"])`, { file: `${dir}/out.txt`, text: awkward });
  assert.equal(await readFile(`${dir}/out.txt`, "utf8"), awkward);
  await rm(dir, { recursive: true });
});

test("printing to stdout doesn't break anything", async () => {
  await runPython(`print("By downloading data you agree to the terms")`);
});

test("throws when Python fails, with the traceback", async () => {
  await assert.rejects(runPython(`raise ValueError("boom")`), /boom/);
});
