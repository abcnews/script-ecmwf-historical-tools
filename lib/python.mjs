// @ts-check
// Runs small Python snippets from the Node scripts, for the ECMWF Python clients
// (ecmwf-datastores-client, ecmwf-opendata) that have no Node equivalent.
// The image installs them in a venv that is first on the PATH (see Dockerfile).

import { $ } from "zx";

/**
 * Python run before every snippet. sys.stdout points at stderr because zx shows stderr live but
 * hides stdout, so print() and library notices (e.g. ecmwf-opendata's licence notice) still show.
 */
const PRELUDE = `
import json, sys
options = json.loads(sys.argv[1])
sys.stdout = sys.stderr
`;

/**
 * Runs a snippet of Python. Nothing is returned: success or failure comes from the exit code only,
 * so nothing a library prints can break it. A snippet that needs to hand back data writes a file.
 *
 * Inside the snippet, `options` is a dict of the values passed in, and `json` and `sys` are imported.
 * Values go in as a separate JSON argument, never into the code string, so quoting can't break the code.
 * The snippet may be indented to match the JS around it: the indentation every line shares is removed.
 * Throws if Python exits non-zero; the error's stderr holds the traceback.
 *
 * @param {string} code Python source
 * @param {Record<string, unknown>} [options]
 * @returns {Promise<void>}
 */
export async function runPython(code, options = {}) {
  // ---- Dedent ----
  // Python's indentation is syntax, so only the shared part is removed and nested blocks keep theirs.
  const lines = code.replace(/^\s*\n|\n\s*$/g, "").split("\n");
  const sharedIndent = Math.min(
    ...lines
      .filter((line) => line.trim())
      .map((line) => line.match(/^[ \t]*/)?.[0].length ?? 0),
  );
  const snippet = lines.map((line) => line.slice(sharedIndent)).join("\n");

  // ---- Run ----
  // verbose off, even if the calling script turned it on: echoing the whole script is noise.
  await $({ verbose: false })`python3 -c ${PRELUDE + snippet} ${JSON.stringify(options)}`;
}
