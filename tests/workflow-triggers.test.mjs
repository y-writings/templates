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
	assert.match(
		workflow,
		/^on:\n {2}issue_comment:\n {4}types: \[created\]\n {2}pull_request:\n/m,
	);
	assert.match(
		workflow,
		/github\.event_name == 'pull_request' && github\.event\.pull_request\.head\.repo\.full_name == github\.repository/,
	);
	assert.doesNotMatch(workflow, /actions\/checkout/);
});

test("deployment preflight follows the pinned IDs across an owner rename", () => {
	const workflow = workflows["deployment-protection-probe.yml"];
	assert.match(workflow, /on:\n {2}workflow_dispatch:\npermissions: \{\}/);
	const [preflight, probe] = workflow.split("\n  probe:\n");
	assert.match(probe, /needs: preflight/);
	assert.equal(
		probe
			.match(/if: \|-\n([\s\S]*?)environment:/)[1]
			.trim()
			.replace(/\s+/g, " "),
		"needs.preflight.result == 'success' && github.run_attempt == 1 && " +
			"github.actor == github.repository_owner && github.triggering_actor == github.repository_owner",
	);

	// Read only the conjunction of equality checks in the actual job condition.
	const terms = preflight
		.match(/if: \|-\n([\s\S]*?)runs-on:/)[1]
		.trim()
		.split(/\s+&&\s+/);
	function allows(login, overrides = {}) {
		const context = {
			repository: `${login}/templates`,
			repository_owner: login,
			repository_id: "1201016915",
			repository_owner_id: "96107941",
			event_name: "workflow_dispatch",
			ref: "refs/heads/main",
			run_attempt: 1,
			actor_id: "96107941",
			actor: login,
			triggering_actor: login,
			...overrides,
		};
		return terms.every((term) => {
			const [, key, other, literal, number] = term.match(
				/^github\.(\w+) == (?:github\.(\w+)|'([^']+)'|(\d+))$/,
			);
			assert.ok(Object.hasOwn(context, key));
			const expected = other ? context[other] : (literal ?? Number(number));
			return (
				String(context[key]).toLowerCase() === String(expected).toLowerCase()
			);
		});
	}

	assert.ok(allows("y-writings"));
	assert.ok(allows("renamed"));
	for (const overrides of [
		{ repository_id: "123" },
		{ repository_owner_id: "123", actor_id: "123" },
		{ actor_id: "123" },
		{ actor: "other" },
		{ triggering_actor: "other" },
		{ event_name: "push" },
		{ ref: "refs/heads/other" },
		{ run_attempt: 2 },
	]) {
		assert.equal(
			allows("y-writings", overrides),
			false,
			JSON.stringify(overrides),
		);
	}
});
