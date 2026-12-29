import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";

const workflowDir = new URL("../.github/workflows/", import.meta.url);
const workflowNames = (await readdir(workflowDir)).filter((name) =>
  /\.ya?ml$/.test(name),
);
const workflows = Object.fromEntries(
  await Promise.all(
    workflowNames.map(async (name) => [
      name,
      await readFile(new URL(name, workflowDir), "utf8"),
    ]),
  ),
);

test("managed workflows do not use pull_request_target", () => {
  for (const [name, contents] of Object.entries(workflows)) {
    assert.doesNotMatch(
      contents,
      /pull_request_target/,
      `${name} still uses pull_request_target`,
    );
  }
});

test("docs approval runs on same-repository pull_request events", () => {
  const workflow = workflows["00-comment-approve.yaml"];
  assert.match(workflow, /^on:\n  issue_comment:\n    types: \[created\]\n  pull_request:\n/m);
  assert.match(
    workflow,
    /github\.event_name == 'pull_request' && github\.event\.pull_request\.head\.repo\.full_name == github\.repository/,
  );
  assert.doesNotMatch(workflow, /actions\/checkout/);
});
