// @ts-check
// Runs small Python snippets from the Node scripts, for the ECMWF Python clients
// (ecmwf-datastores-client, ecmwf-opendata) that have no Node equivalent.
// The image installs them in a venv that is first on the PATH (see Dockerfile).

import { $ } from "zx";

/**
 * Runs a snippet of Python and returns the JSON it prints last.
 *
 * Inside the snippet, `options` is a dict of the values passed in, and `json` is imported.
 * Values go in as a separate JSON argument, never into the code string, so quoting can't break the code.
 * The snippet may be indented to match the JS around it: the indentation every line shares is removed.
 * Python's stderr (e.g. a client's progress logging) is shown live. Throws if Python exits non-zero.
 *
 * @param {string} code Python source
 * @param {Record<string, unknown>} [options]
 * @returns {Promise<any>} the parsed last line of stdout, or null if nothing was printed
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
  const script = `import json, sys\noptions = json.loads(sys.argv[1])\n${snippet}`;
  // zx shows stderr live by default (e.g. a client's progress logging) and captures stdout.
  // verbose off, even if the calling script turned it on: echoing the whole script and its stdout is noise.
  const { stdout } = await $({ verbose: false })`python3 -c ${script} ${JSON.stringify(options)}`;

  // Last line only: libraries may print other things to stdout
  return JSON.parse(stdout.trim().split("\n").at(-1) || "null");
}
