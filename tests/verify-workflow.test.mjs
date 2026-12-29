import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("templates repository runs tests and linters in CI", async () => {
	const workflowPath = new URL(
		"../.github/workflows/verify.yaml",
		import.meta.url,
	);
	assert.equal(existsSync(workflowPath), true, "verify.yaml is missing");
	const workflow = await readFile(workflowPath, "utf8");
	assert.match(workflow, /^on:\n {2}pull_request:\n/m);
	assert.doesNotMatch(workflow, /pull_request_target/);
	assert.match(workflow, /mise run check/);

	const projectConfig = await readFile(
		new URL("../.mise/config.toml", import.meta.url),
		"utf8",
	);
	assert.match(projectConfig, /\[tasks\.check\]/);
	assert.match(projectConfig, /node --test/);
	assert.match(projectConfig, /biome check/);
	assert.match(projectConfig, /yamlfmt -lint/);
});
