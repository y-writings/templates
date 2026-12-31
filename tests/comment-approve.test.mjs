import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const workflow = await readFile(
	new URL("../.github/workflows/00-comment-approve.yaml", import.meta.url),
	"utf8",
);
const [approval, docs] = workflow.split("\n  approve-docs-and-config:\n");

test("approval keeps both triggers and checks before issuing a token", () => {
	assert.ok(
		approval.includes(`on:
  issue_comment:
    types: [created]
  pull_request:
    types: [opened, synchronize, reopened, ready_for_review]
permissions:
  contents: read
jobs:
  approve:`),
	);
	assert.match(
		docs,
		/permissions:\n {6}contents: read\n {6}pull-requests: read/,
	);
	assert.equal(
		approval
			.match(/if: \|-\n([\s\S]*?)runs-on:/)[1]
			.trim()
			.replace(/\s+/g, " "),
		"github.event_name == 'issue_comment' && github.event.action == 'created' && " +
			"github.event.issue.pull_request && github.event.issue.state == 'open' && " +
			"github.event.comment.user.type == 'User' && github.event.repository.owner.id == 96107941 && " +
			"github.event.comment.user.id == github.event.repository.owner.id && github.event.comment.body == 'approve'",
	);
	assert.deepEqual(
		approval
			.split("      - name: ")
			.slice(1)
			.map((step) => step.match(/^ {8}if: (.*)$/m)?.[1]),
		[
			undefined,
			"steps.check.outputs.matched == 'true'",
			"steps.check.outputs.matched == 'true'",
		],
	);
});

test("only the numeric owner ID can approve via a new open PR comment", (t) => {
	const dir = mkdtempSync(join(tmpdir(), "approve-"));
	t.after(() => rmSync(dir, { recursive: true }));
	const output = join(dir, "output");
	const check = approval.match(/id: check\n {8}run: \|\n((?: {10}.*\n)+)/)[1];
	const owner = { type: "User", id: 96107941, login: "y-writings" };
	const issue = { state: "open", pull_request: {} };
	function match(
		user,
		body = "approve",
		overrides = {},
		event = "issue_comment",
	) {
		writeFileSync(output, "");
		const result = spawnSync("bash", ["-ec", check], {
			env: {
				PATH: process.env.PATH,
				GITHUB_EVENT_NAME: event,
				GITHUB_EVENT_PATH: "-",
				GITHUB_OUTPUT: output,
			},
			input: JSON.stringify({
				action: "created",
				repository: { owner },
				issue,
				comment: { user, body },
				...overrides,
			}),
			encoding: "utf8",
		});
		assert.equal(result.status, 0, result.stderr);
		return readFileSync(output, "utf8");
	}
	assert.equal(match(owner), "matched=true\n");
	assert.equal(match({ ...owner, login: "renamed" }), "matched=true\n");
	for (const id of [123, undefined, null, 0, "96107941"]) {
		const user = { ...owner, id };
		assert.equal(match(user), "");
		assert.equal(match(user, "approve", { repository: { owner: user } }), "");
	}
	assert.equal(match({ ...owner, type: "Bot" }), "");
	assert.equal(match(owner, "approve", {}, "pull_request"), "");
	assert.equal(match(owner, "approve", { action: "edited" }), "");
	assert.equal(match(owner, "approve", { issue: { state: "open" } }), "");
	assert.equal(
		match(owner, "approve", { issue: { ...issue, state: "closed" } }),
		"",
	);
	for (const body of ["APPROVE", "/approve", "approve\n", "please approve"]) {
		assert.equal(match(owner, body), "");
	}
});
