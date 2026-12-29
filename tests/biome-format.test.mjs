import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import test from "node:test";

const lefthook = await readFile(
	new URL("../lefthook.yaml", import.meta.url),
	"utf8",
);

test("Biome formats and lints JavaScript as well as JSON", () => {
	assert.match(lefthook, /glob: "\*\.\{json,jsonc,js,mjs,cjs\}"/);
	const result = spawnSync("biome", ["check", "."], {
		encoding: "utf8",
	});
	assert.equal(
		result.status,
		0,
		`${result.stdout}${result.stderr}`.trim() || "biome is required",
	);
});
