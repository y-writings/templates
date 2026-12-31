import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";

const contract = await readFile(
	new URL("../.driftline/contract.toml", import.meta.url),
	"utf8",
);
const workflowDir = new URL("../.github/workflows/", import.meta.url);

function contractPaths(toml) {
	return [...toml.matchAll(/path = "([^"]+)"/g)].map(([, path]) => path);
}

test("every driftline contract path exists in the source repository", () => {
	const missing = contractPaths(contract).filter(
		(path) => !existsSync(new URL(`../${path}`, import.meta.url)),
	);
	assert.deepEqual(missing, []);
});

test("every workflow file is registered in the driftline contract", async () => {
	const localWorkflows = new Set([
		".github/workflows/verify.yaml",
		".github/workflows/templates-sync-pilot.yaml",
		".github/workflows/deployment-protection-probe.yml",
	]);
	const registered = new Set(
		contractPaths(contract).filter((path) =>
			path.startsWith(".github/workflows/"),
		),
	);
	const actual = (await readdir(workflowDir))
		.filter((name) => /\.ya?ml$/.test(name))
		.map((name) => `.github/workflows/${name}`)
		.filter((path) => !localWorkflows.has(path))
		.sort();
	assert.deepEqual(actual, [...registered].sort());
	for (const path of localWorkflows) {
		assert.equal(
			existsSync(new URL(`../${path}`, import.meta.url)),
			true,
			`${path} is missing`,
		);
		assert.equal(registered.has(path), false, `${path} must stay repo-local`);
	}
});

test("PR title rules start with defaults and stay repository-owned", async () => {
	assert.match(
		contract,
		/^pr-title = \{ path = "\.github\/pr-title\.json", mode = "template" \}$/m,
	);
	const config = await readFile(
		new URL("../.github/pr-title.json", import.meta.url),
		"utf8",
	);
	assert.deepEqual(JSON.parse(config), {});
});

test("Driftline manages the shared PR title workflow", () => {
	assert.match(
		contract,
		/^semantic-pr-check = \{ path = "\.github\/workflows\/00-semantic-pr-check\.yaml", mode = "managed" \}$/m,
	);
});
