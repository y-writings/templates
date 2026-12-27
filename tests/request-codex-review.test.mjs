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
  ...workflow.matchAll(/^        run: \|\n((?:          .*\n|\n)+)/gm),
].map(([, script]) => script.replace(/^          /gm, ""));

test("only new comments on open PRs can reach the relay", () => {
  assert.match(
    workflow,
    /on:\n  issue_comment:\n    types: \[created\]\npermissions: \{\}/,
  );
  assert.match(
    workflow,
    /github\.event\.issue\.pull_request &&\s+github\.event\.issue\.state == 'open' &&/,
  );
  assert.match(workflow, /if: steps\.check\.outputs\.matched == 'true'/);
  assert.doesNotMatch(workflow, /actions\/checkout/);
});

test("requires the exact Cursor bot identity and command", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "review-relay-"));
  t.after(() => rmSync(dir, { recursive: true }));
  const output = join(dir, "output");
  function match(body, login = "cursor[bot]", type = "Bot") {
    writeFileSync(output, "");
    const result = spawnSync("bash", ["-ec", check], {
      env: {
        PATH: process.env.PATH,
        GITHUB_EVENT_PATH: "-",
        GITHUB_OUTPUT: output,
      },
      input: JSON.stringify({ comment: { body, user: { login, type } } }),
      encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
    return readFileSync(output, "utf8");
  }
  assert.equal(match("/codex-review"), "matched=true\n");
  assert.equal(match("/codex-review", "another[bot]"), "");
  assert.equal(match("/codex-review", "cursor[bot]", "User"), "");
  for (const body of [
    "/CODEX-REVIEW",
    " /codex-review",
    "/codex-review\n",
    "/codex-review please",
    "@codex review",
  ]) {
    assert.equal(match(body), "");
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
