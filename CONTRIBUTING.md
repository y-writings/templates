# Contributing

## Pull requests

### Pull request body

Write the pull request body using the repository's
[pull request template](.github/pull_request_template.md). Follow all instructions
in the template, including its language, length, and verification requirements.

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
