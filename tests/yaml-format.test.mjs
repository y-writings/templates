import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

test("tracked YAML files match yamlfmt", () => {
  const result = spawnSync("yamlfmt", ["-lint", "."], {
    encoding: "utf8",
  });
  assert.equal(
    result.status,
    0,
    `${result.stdout}${result.stderr}`.trim() || "yamlfmt is required",
  );
});
