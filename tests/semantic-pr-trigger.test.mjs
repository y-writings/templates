import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const workflow = await readFile(
	new URL("../.github/workflows/00-semantic-pr-check.yaml", import.meta.url),
	"utf8",
);

test("semantic PR check uses pull_request so public repositories can start it", () => {
	assert.match(workflow, /^on:\n {2}pull_request:\n/m);
	assert.doesNotMatch(workflow, /pull_request_target/);
	assert.match(
		workflow,
		/types:\n {6}- opened\n {6}- reopened\n {6}- edited\n {6}- synchronize\n/,
	);
});

test("semantic-pr uses only the pinned action and repository configuration", () => {
	assert.match(
		workflow,
		/^permissions:\n {2}contents: read\njobs:\n {2}semantic-pr:\n/m,
	);
	assert.match(
		workflow,
		/ {4}steps:\n {6}- uses: yororaji\/pr-title-action@[0-9a-f]{40}\n {8}with:\n {10}config-path: \.github\/pr-title\.json\n$/,
	);
});

test("the PR template keeps the required revision field", async () => {
	const template = await readFile(
		new URL("../.github/pull_request_template.md", import.meta.url),
		"utf8",
	);
	assert.match(template, /^SKILL Revision: /m);
});
