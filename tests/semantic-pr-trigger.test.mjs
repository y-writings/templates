import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const workflow = await readFile(
  new URL("../.github/workflows/00-semantic-pr-check.yaml", import.meta.url),
  "utf8",
);

test("semantic PR check uses pull_request so public repositories can start it", () => {
  assert.match(workflow, /^on:\n  pull_request:\n/m);
  assert.doesNotMatch(workflow, /pull_request_target/);
  assert.match(workflow, /permissions:\n  pull-requests: read\n/);
  assert.match(
    workflow,
    /types:\n      - opened\n      - reopened\n      - edited\n      - synchronize\n/,
  );
});
