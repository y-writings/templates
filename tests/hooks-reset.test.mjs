import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
	cpSync,
	existsSync,
	mkdtempSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("00:setup tolerates an absent local hooksPath but stops before reset on a config lock", (t) => {
	const cwd = mkdtempSync(join(tmpdir(), "hooks-reset-"));
	t.after(() => rmSync(cwd, { recursive: true, force: true }));
	const options = {
		cwd,
		encoding: "utf8",
		env: {
			HOME: cwd,
			PATH: `${cwd}:${process.env.PATH}`,
			GIT_CONFIG_NOSYSTEM: "1",
			MISE_TRUSTED_CONFIG_PATHS: cwd,
			MISE_OFFLINE: "1",
			MISE_AUTO_INSTALL: "false",
			MISE_YES: "1",
		},
	};
	const git = (...args) => execFileSync("git", args, options).trim();
	const setup = () => spawnSync("mise", ["run", "00:setup"], options);
	git("init", "-q");
	for (const file of [".miserc.toml", ".mise/config.baseline.toml"]) {
		cpSync(new URL(`../${file}`, import.meta.url), join(cwd, file));
	}
	writeFileSync(join(cwd, "lefthook"), '#!/bin/sh\necho "ran $1"\n', {
		mode: 0o755,
	});

	git("config", "--local", "core.hooksPath", "custom");
	const hook = join(cwd, ".git/hooks/pre-commit");
	writeFileSync(hook, "keep");
	writeFileSync(join(cwd, ".git/config.lock"), "");
	const locked = setup();
	assert.notEqual(locked.status, 0);
	assert.match(locked.stderr, /check Git config locks and permissions/);
	assert.equal(git("config", "--local", "core.hooksPath"), "custom");
	assert.ok(existsSync(hook));
	assert.doesNotMatch(locked.stdout, /ran install/);

	rmSync(join(cwd, ".git/config.lock"));
	git("config", "--local", "--add", "core.hooksPath", "other");
	const retry = setup();
	assert.equal(retry.status, 0, retry.stderr);
	assert.equal(existsSync(hook), false);
	assert.equal(
		spawnSync(
			"git",
			["config", "--local", "--get-all", "core.hooksPath"],
			options,
		).status,
		1,
	);
	assert.match(retry.stdout, /ran install/);

	const absent = setup();
	assert.equal(absent.status, 0, absent.stderr);
	assert.match(absent.stdout, /local core\.hooksPath is already unset/);
	assert.match(absent.stdout, /ran install/);
});
