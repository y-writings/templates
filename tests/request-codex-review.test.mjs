import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const workflow = await readFile(
	new URL("../.github/workflows/request-codex-review.yml", import.meta.url),
	"utf8",
);
const [check, post] = [
	...workflow.matchAll(/^ {8}run: \|\n((?: {10}.*\n|\n)+)/gm),
].map(([, script]) => script.replace(/^ {10}/gm, ""));

test("only new comments on open PRs can reach the relay", () => {
	assert.match(
		workflow,
		/on:\n {2}issue_comment:\n {4}types: \[created\]\npermissions: \{\}/,
	);
	const gate = workflow
		.match(/if: \|-\n([\s\S]*?)runs-on:/)[1]
		.replace(/\s+/g, " ")
		.trim();
	assert.equal(
		gate,
		"github.event.issue.pull_request && github.event.issue.state == 'open' && " +
			"github.event.comment.body == '/codex-review' && ( " +
			"(github.event.comment.user.type == 'Bot' && github.event.comment.user.login == 'cursor[bot]') || " +
			"(github.event.comment.user.type == 'User' && github.event.repository.owner.id == 96107941 && " +
			"github.event.comment.user.id == github.event.repository.owner.id) )",
	);
	assert.match(workflow, /if: steps\.check\.outputs\.matched == 'true'/);
	assert.doesNotMatch(workflow, /actions\/checkout/);
});

test("accepts only Cursor or the pinned owner on an open PR", (t) => {
	const dir = mkdtempSync(join(tmpdir(), "review-relay-"));
	t.after(() => rmSync(dir, { recursive: true }));
	const output = join(dir, "output");
	const cursor = { login: "cursor[bot]", type: "Bot" };
	const owner = { login: "y-writings", type: "User", id: 96107941 };
	const issue = {
		state: "open",
		pull_request: { url: "https://api.github.com/repos/owner/repo/pulls/42" },
	};
	const command = "/codex-review";
	function match(user, body = command, overrides = {}) {
		writeFileSync(output, "");
		const result = spawnSync("bash", ["-ec", check], {
			env: {
				PATH: process.env.PATH,
				GITHUB_EVENT_PATH: "-",
				GITHUB_OUTPUT: output,
			},
			input: JSON.stringify({
				action: "created",
				issue,
				repository: { owner },
				comment: { body, user },
				...overrides,
			}),
			encoding: "utf8",
		});
		assert.equal(result.status, 0, result.stderr);
		return readFileSync(output, "utf8");
	}
	assert.equal(match(cursor), "matched=true\n");
	assert.equal(match(owner), "matched=true\n");
	assert.equal(match({ ...owner, login: "renamed" }), "matched=true\n");
	for (const user of [
		{ ...cursor, login: "another[bot]" },
		{ ...cursor, login: "Cursor[bot]" },
		{ ...cursor, type: "User" },
		{ ...owner, type: "Bot" },
		{ ...owner, id: 123 },
		{ ...owner, id: null },
		{ ...owner, id: 0 },
		{ ...owner, id: "96107941" },
		{ type: "User" },
	]) {
		assert.equal(match(user), "");
	}
	const other = { ...owner, id: 123 };
	assert.equal(match(other, command, { repository: { owner: other } }), "");
	assert.equal(match(owner, command, { repository: { owner: other } }), "");
	for (const user of [owner, cursor]) {
		assert.equal(match(user, command, { action: "edited" }), "");
		assert.equal(match(user, command, { issue: { state: "open" } }), "");
		assert.equal(
			match(user, command, { issue: { ...issue, state: "closed" } }),
			"",
		);
		for (const body of [
			"/CODEX-REVIEW",
			" /codex-review",
			"/codex-review\n",
			"/codex-review please",
			"@codex review",
		]) {
			assert.equal(match(user, body), "");
		}
	}
});

function request({ token = "fake-token", state = "open", fail } = {}) {
	// Record calls on a separate descriptor, including those in command substitutions.
	const stub = `
    gh() {
      echo "$*" >&3
      if [[ "$2" == --method ]]; then method=POST; else method=GET; fi
      if [[ "$FAIL" == "$method" ]]; then
        echo "$GH_TOKEN" >&2
        return 1
      fi
      if [[ "$method" == GET ]]; then echo "$STATE"; fi
    }
  `;
	const result = spawnSync("bash", ["-ec", stub + post], {
		env: {
			GH_TOKEN: token,
			GITHUB_REPOSITORY: "owner/repo",
			PR_NUMBER: "42",
			STATE: state,
			FAIL: fail,
		},
		stdio: ["ignore", "pipe", "pipe", "pipe"],
		encoding: "utf8",
	});
	assert.doesNotMatch(result.stdout + result.stderr, /fake-token/);
	return {
		status: result.status,
		calls: result.output[3].trim(),
		message: result.stdout,
	};
}

const get = "api repos/owner/repo/pulls/42 --jq .state";

test("posts one fixed request per invocation while the PR remains open", () => {
	const result = request();
	assert.equal(result.status, 0);
	assert.equal(
		result.calls,
		get +
			"\napi --method POST repos/owner/repo/issues/42/comments --raw-field body=@codex review --silent",
	);
	assert.equal(request({ state: "closed" }).calls, get);
});

test("missing secrets and API errors fail without printing credentials", () => {
	for (const options of [{ token: "" }, { fail: "GET" }, { fail: "POST" }]) {
		const result = request(options);
		assert.equal(result.status, 1);
		assert.match(result.message, /::error::/);
		if (!options.token && !options.fail) assert.equal(result.calls, "");
		if (options.fail === "GET") assert.equal(result.calls, get);
	}
});
