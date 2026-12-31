# Templates

This repository manages baseline configuration for repositories maintained by [y-writings](https://github.com/y-writings).

It is designed to be used with
[driftline](https://github.com/y-writings/driftline) to apply these baseline
settings across those repositories.

## PR title checks

The managed `.github/workflows/00-semantic-pr-check.yaml` runs
[`pr-title-action`](https://github.com/y-writings/pr-title-action/tree/a0e3ef247cea6dbbeb96b52ced711e5aede9bbfb)
as `semantic-pr` when a pull request is opened, reopened, edited or synchronized.
With `contents: read`, the action fetches `.github/pr-title.json` from the
base repository at `pull_request.base.sha`. Changes in the pull request itself
cannot change the rules used to check its title.

Driftline supplies `.github/pr-title.json` as a `template`. Keep `{}` for the
default types, a 72 Unicode code point limit and optional scope. To require a
scope, restrict types and raise the limit in one repository, use:

```json
{
  "require-scope": true,
  "types": ["feat", "fix"],
  "max-length": 80
}
```

With `{}`, `fix: 入力を検証` passes. With the example above, it fails because
the scope is missing. Editing the title to `fix(api): 入力を検証` passes both.

### Roll out to existing repositories

1. Hold back the managed workflow sync. Normal Driftline sync skips template
   files in existing repositories.
2. While the old workflow is active, merge a separate configuration PR into
   every target base branch in every receiving repository. Verify that each
   base commit contains valid JSON at `.github/pr-title.json`, even for `{}`.
   A missing, unreadable or invalid configuration fails the check.
3. Once all target branches are ready, sync the managed workflow in a new PR.
   Verify `semantic-pr` against the rules on each base. Keep future rule changes
   in the repository's JSON file.

## PR diff statistics

The `PR diff statistics` workflow groups the files changed by a pull request
according to `.github/pr-diff-groups.json`. The top-level `output` setting
selects where the report is maintained:

- `"comment"` creates or updates the action's fixed pull request comment. This
  is also the default when `output` is omitted.
- `"pr-body"` updates a report region in the pull request body. The shared
  configuration uses this mode.

For `pr-body` mode, place exactly one ordered marker pair wherever the report
should appear in the pull request template:

```markdown
<!-- pr-diff-statistics:start -->

_Statistics are added after the pull request is opened._

<!-- pr-diff-statistics:end -->
```

The action preserves the markers and everything outside them. If neither
marker exists, it appends the marked region to the body; malformed, reversed,
or duplicate markers cause the action to fail without modifying the body.

The workflow token needs `contents: read` to load configuration from the pull
request head and `pull-requests: write` to update either the pull request body
or its fixed comment. No separate action input is needed to select the output.

## Approving a pull request from a comment

The `[00] Approve pull request from comment` workflow lets an authorized user ask
the existing approver GitHub App to approve an open pull request. Add a new comment
whose entire body is exactly `approve` to the pull request conversation. Comments
on issues, comments on closed or merged pull requests, edited comments, other text,
and comments from other accounts are ignored. The commenter must be a User
with GitHub ID `96107941` and own the repository. A rename preserves access.

The same workflow also approves an open pull request that changes only
documentation or non-executable configuration. That job runs on
`pull_request` for `opened`, `synchronize`, `reopened`, and
`ready_for_review`, and only when the head branch is in this repository.
Public repositories block `pull_request_target` by default, so the job uses
`pull_request` and skips fork pull requests. It calls `pr-seal-action` with
`path-preset: docs-and-config`, `require-expected-author` set to false,
`auto-merge` set to false, and `on-ineligible` set to `skip`. A pull request
that changes anything else is left unapproved and the job succeeds. The job
does not check out the pull request.

The workflow only submits an approving review. It does not enable auto-merge or
merge the pull request, and it does not check out or execute pull request code.

Repository administrators must configure the existing approver GitHub App with:

- A `PR_APPROVER_APP_ID` Actions variable containing the App ID.
- A `PR_APPROVER_APP_PRIVATE_KEY` Actions secret containing the App private key.
- **Pull requests: Read and write** and **Contents: Read** permissions on the
  App, with the App installed on this repository. The comment job requests only
  pull request write. The documentation job also requests contents read so it
  can check git file modes.

To change who may invoke the command, update both owner ID checks in
`.github/workflows/00-comment-approve.yaml`. Keep the full-body equality check for
`approve` so that prose containing the word does not trigger an approval.

## Requesting a Codex review

The [review relay](.github/workflows/request-codex-review.yml) posts
`@codex review` as the token owner for a new comment containing exactly
`/codex-review` in an open pull request's **Conversation**. It accepts
`cursor[bot]` (Bot) or the personal account `y-writings` (User), including
comments posted by Codex Cloud as that account. The personal account must
own the repository. Both IDs must match GitHub user ID `96107941`, so a
rename preserves access and a transfer does not authorize a new owner.
Pushes, edits and the relayed `@codex review` comment do not trigger a request.

### Repository setup

1. Install the workflow on the default branch and enable GitHub Actions.
   GitHub only runs `issue_comment` workflows from the default branch.
2. Connect your GitHub account to Codex and enable
   [Codex code review](https://learn.chatgpt.com/docs/third-party/github)
   for this repository. Verify that a manual `@codex review` comment works.
3. From that account, create a fine-grained personal access token. Select
   **Only select repositories**, choose just this repository, and grant
   **Pull requests** → **Read and write**. Set an expiration date.
4. Under **Settings → Secrets and variables → Actions**, add the token as a
   **repository secret** named `CODEX_REVIEW_PAT`. Repeat setup separately
   for each repository using this template. Keep the token out of Cursor.

The workflow gives the default GitHub token no permissions, checks out no
code and exposes the PAT only to the posting step. That step checks that
the PR is still open before posting. If the secret is missing or the API
call fails, check the failed step in Actions and verify the token's scope
and expiration.

### Example instructions for Cursor

> After opening the PR, post a new Conversation comment containing only
> `/codex-review`. Check that my account posts one `@codex review` comment
> and wait for Codex to review the current commit. Address the findings,
> push the fixes, then post a new `/codex-review` comment and check the
> review for the new commit. Repeat until the findings are resolved.

The workflow finishes after posting the request. Cursor monitors the
review and handles any fixes.

## Rolling out the skill revision check

Start with [local checks for human PRs and completion reports](CONTRIBUTING.md#shared-skill-revision).
The shared semantic workflow and baseline mise task carry the same checker
within the existing driftline contract. Keep the workflow and task together.
The pilot remains pinned to its original source and file set.

Leave the repository variable unset while existing automation produces
sync PRs without measurements. Inventory those producers and outstanding PRs
before enforcement. Arrange measured output or pause those flows for a
separate decision. No bot, branch, author or automatic approval bypasses
the format check. Existing title checks and approval jobs remain independent.

Once a public repository has the reviewed workflow on its base and all PR
sources are ready, an administrator can opt in with the Actions variable
`SKILL_REVISION_REQUIRED=true`. Check a PR with a missing value, edit the
body to supply a measured value and confirm the latest `skill-revision`
result before considering a required status. Verify the final body locally
after automated edits that may not trigger another run. Leave private
repositories on local checks only.

The job uses the existing pull request events, including edits. It reads
the runner event file with no token permissions, checkout, secrets or
network calls. The workflow definition itself can change in a PR. Review
workflow and task changes against the trusted base and run the local check
from that base, especially for PRs changing the checker. Never run an
untrusted PR's mise configuration to validate its report.
