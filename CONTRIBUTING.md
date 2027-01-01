# Contributing

## Pull requests

### Pull request body

Write the pull request body using the repository's
[pull request template](.github/pull_request_template.md). Follow all instructions
in the template, including its language, length, and verification requirements.

### Shared skill revision

For each task completion and PR, record the full commit of the canonical
skills repository actually used by the native distribution for that run.
Read the measured revision from the run record. Never substitute a branch
tip, the project commit or an example. Use one unindented plain-text line,
outside comments and code, with no trailing whitespace. Leave a blank line
before the field to separate it from link titles and image descriptions.

```text
SKILL Revision: <sha>
SKILL Revision: <sha>, <sha>
```

Choose one form. Replace each placeholder with 40 lowercase hexadecimal
digits. For a PR covering multiple runs, include every distinct observed
revision once, separated by a comma and one space. Update the body after
further runs. Publish only the revision values. Keep private repository
URLs, paths, receipts and profile details out of public reports and PRs.

If measurement is missing, even on a provisional PR, write
`SKILL Revision: unavailable` and give a non-sensitive reason on a separate
line. Flag any gaps even if other runs have measurements. Hold the merge
or report until the missing evidence is available.

For the local check, Dot reads the final PR body before merge and the
completion report before delivery. Confirm that each revision contains
exactly 40 lowercase hexadecimal digits and matches the skills commit
recorded for the corresponding run. Check that every run is accounted for.
Repeat the comparison after any edits. A passing title check does not
verify the revision.

### Pull request title

Write the pull request title in the Conventional Commits format:

```text
<type>[optional scope]: <description>
```

Check [.github/pr-title.json](.github/pr-title.json) on the base branch for
allowed types, scope requirements and the title length limit. By default,
scope is optional, the limit is 72 Unicode code points and the types are
`build`, `chore`,
`ci`, `docs`, `feat`, `fix`, `perf`, `refactor`, `revert`, `style`, or `test`.
Use one space after the colon and a nonempty description
without a final `.` or `。`.

Examples with the default rules:

```text
docs: add pull request contribution guidelines
fix(actions): validate pull request titles
feat: driftline の配布対象に CONTRIBUTING.md を追加
```
