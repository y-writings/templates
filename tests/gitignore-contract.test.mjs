import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const gitignore = await readFile(new URL("../.gitignore", import.meta.url), "utf8");
const contract = await readFile(
  new URL("../.driftline/contract.toml", import.meta.url),
  "utf8",
);

function contractGitignoreEntries(toml) {
  const match = toml.match(/^\[gitignore\]\nentries = \[(.*)\]$/m);
  assert.ok(match, "contract is missing [gitignore] entries");
  return [...match[1].matchAll(/"([^"]+)"/g)].map(([, entry]) => entry);
}

test("root gitignore matches the driftline contract and omits removed Entire paths", () => {
  const entries = contractGitignoreEntries(contract);
  const lines = gitignore
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));
  assert.deepEqual(lines, entries);
  assert.doesNotMatch(gitignore, /entire/i);
  assert.doesNotMatch(contract, /entire/i);
});
