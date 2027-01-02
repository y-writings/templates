"""One reviewed transition. No ref, path or command comes from dispatch input."""
import base64
import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

CENTRAL = "y-writings/templates"
TARGET = "y-writings/pr-title-action"
REPO = "/repos/" + TARGET
URL = "https://github.com/" + TARGET + ".git"
APP, INSTALL, BOT, PROJECT = 6462482, 199326777, 375495902, 1516506438
SLUG = "y-writings-templates-sync"
LOGIN = SLUG + "[bot]"
OWNER = 96107941
SOURCE = "e2b3535beb2cf83c8c4af193ec58a6bb40b2831b"
BASELINE = "5e2dff45e3cf0ffd2c7a6b7da9aa15431c45ca5c"
TOOL = "4b73c1eeac1e2693379c031dcd30f270c3173791"
BASE = "2d564de814e23395f2cd262b0676b6611a51e1cf"
TREE = "bdbf3ac3d3e36d861575fa639624e9461628a8fd"
HEAD = "78d7345b8e3f441165a1ca193c0654d931419e50"
REF = "refs/heads/sync/templates"
TITLE = "chore: templates e2b3535 の同期を実証"
RECORD = ".driftline/applied.json"
EXPECTED = {
    "CONTRIBUTING.md", ".mise/config.baseline.toml", ".pinact.yaml",
    ".github/workflows/00-comment-approve.yaml",
    ".github/workflows/00-security-scan.yaml",
    ".github/workflows/00-semantic-pr-check.yaml",
    ".github/workflows/pr-diff-statistics.yml", RECORD,
}
PUSH = {"contents": "write", "workflows": "write"}
CREATE = {"pull_requests": "write"}
READ = {"contents": "read", "pull_requests": "read"}


class Hold(Exception):
    pass


def require(condition, reason):
    if not condition:
        raise Hold(reason)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def api(path, auth, method="GET", data=None):
    headers = {"Authorization": "Bearer " + auth, "Accept": "application/vnd.github+json"}
    payload = None if data is None else json.dumps(data).encode()
    if payload is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request("https://api.github.com" + path, payload, headers, method=method)
    try:
        with urllib.request.build_opener(NoRedirect).open(req, timeout=20) as res:
            return json.load(res) if res.status != 204 else None
    except urllib.error.HTTPError as error:
        raise Hold(f"GitHub {method} HTTP {error.code}") from None


def preflight():
    env = os.environ
    require(env["GITHUB_REPOSITORY"] == CENTRAL and env["GITHUB_REPOSITORY_ID"] == "1201016915"
            and env["GITHUB_EVENT_NAME"] == "workflow_dispatch"
            and env["GITHUB_REF"] == "refs/heads/main" and env["GITHUB_REF_PROTECTED"] == "true"
            and env["GITHUB_ACTOR_ID"] == str(OWNER) and env["GITHUB_RUN_ATTEMPT"] == "1"
            and env["GITHUB_WORKFLOW_REF"] == CENTRAL + "/.github/workflows/templates-sync-pilot.yaml@refs/heads/main"
            and env["GITHUB_WORKFLOW_SHA"] == env["GITHUB_SHA"], "dispatch identity")
    event = json.loads(Path(env["GITHUB_EVENT_PATH"]).read_text())
    require(event["inputs"]["confirmation"] == "pr-title-action@2d564de", "confirmation")
    root = "/repos/" + CENTRAL
    token = env["GITHUB_TOKEN"]
    repo = api(root, token)
    require(repo["id"] == 1201016915 and repo["owner"]["id"] == OWNER
            and repo["default_branch"] == "main"
            and api(root + "/git/ref/heads/main", token)["object"]["sha"] == env["GITHUB_SHA"],
            "stale or transferred source")
    path = root + "/environments/templates-sync-pilot"
    gate = api(path, token)
    require(gate["name"] == "templates-sync-pilot" and gate["deployment_branch_policy"]["custom_branch_policies"]
            and any(rule["type"] == "required_reviewers" and len(rule["reviewers"]) == 1
                    and rule["reviewers"][0]["type"] == "User"
                    and rule["reviewers"][0]["reviewer"]["id"] == OWNER
                    for rule in gate["protection_rules"]), "environment protection")
    policies = api(path + "/deployment-branch-policies", token)
    rule = policies["branch_policies"][0] if policies["total_count"] == 1 else {}
    require(rule.get("type") == "branch" and rule.get("name") == "main", "main only")


def run(*args, operation, cwd=None, extra=None, stdin=None, stderr=None, codes=(0,)):
    # Keep credentials and runner control files out of children, including Git and Go.
    env = {"PATH": os.environ["PATH"], "HOME": os.environ["HOME"],
           "GIT_CONFIG_NOSYSTEM": "1", "GIT_CONFIG_GLOBAL": "/dev/null",
           "GIT_TERMINAL_PROMPT": "0", **(extra or {})}
    try:
        result = subprocess.run(args, cwd=cwd, input=stdin, stdout=subprocess.PIPE, stderr=stderr,
                                env=env, timeout=240)
    except (OSError, subprocess.TimeoutExpired) as error:
        raise Hold(f"{operation}: {type(error).__name__}") from None
    require(result.returncode in codes, f"{operation} exit {result.returncode}")
    return result


def git(root, command, *args, extra=None, config=()):
    # Only push receives the installation token in an authorization header.
    stderr = subprocess.PIPE if command == "push" else None
    return run("git", "-c", "core.hooksPath=/dev/null", *config, command, *args,
               operation=f"git {command}", cwd=root, extra=extra, stderr=stderr).stdout.decode().strip()


def checkout(root, url, sha):
    root.mkdir()
    git(root, "init", "-q")
    git(root, "fetch", "--depth=1", "--no-tags", url, sha)
    git(root, "checkout", "-q", "--detach", sha)
    require(git(root, "rev-parse", "HEAD") == sha, "checkout sha")


def report(binary, target, command, final=False):
    result = run(str(binary), command, "--target-dir", str(target), "--commit", SOURCE,
                 operation=f"driftline {command}", extra={"GITHUB_TOKEN": os.environ["GITHUB_TOKEN"]},
                 stderr=subprocess.PIPE, codes=(0, 1, 2, 3))
    if result.returncode in (1, 3):
        raise Hold(f"driftline {command} exit {result.returncode}. Review the pinned plan in an isolated checkout.")
    obj = json.loads(result.stdout)
    expected = (0, "unchanged") if final else ((2, "safe") if command == "plan" else (0, "applied"))
    status = result.returncode, obj["status"]
    if command == "plan" and not final and status == (0, "unchanged"):
        require(obj["commit"] == SOURCE and all(c["status"] == "synced" for c in obj["changes"]), "empty plan")
        return False
    require(status == expected and obj["commit"] == SOURCE, f"{command} exit {result.returncode}")
    changes = obj["changes"]
    require(all(c["status"] in ("synced", "update") for c in changes)
            and len({c["path"] for c in changes}) == len(changes)
            and {c["path"] for c in changes if c["status"] == "update"} == (set() if final else EXPECTED),
            "unexpected plan")
    return True


def prepare(root):
    tool, target, binary = root / "tool", root / "target", root / "driftline"
    checkout(tool, "https://github.com/y-writings/driftline.git", TOOL)
    run("go", "build", "-mod=readonly", "-o", str(binary), "./src/cmd/driftline", cwd=tool,
        operation="go build", extra={"GOTOOLCHAIN": "go1.26.3", "GOWORK": "off"})
    checkout(target, URL, BASE)
    require(json.loads((target / RECORD).read_text())["commit"] == BASELINE
            and json.loads((target / ".github/pr-title.json").read_text()) == {}
            and json.loads((target / ".github/pr-diff-groups.json").read_text())["version"] == 1,
            "target prerequisites")
    if not report(binary, target, "plan"):
        return None
    report(binary, target, "update")
    report(binary, target, "plan", final=True)
    git(target, "add", "-A")
    require(set(git(target, "diff", "--cached", "--name-only").splitlines()) == EXPECTED
            and git(target, "write-tree") == TREE, "unreviewed content or modes")
    # Reproducible commit identity for this one immutable base/tree pair.
    stamp = "2026-12-30T00:00:00Z"
    head = git(target, "commit-tree", TREE, "-p", BASE, "-m", TITLE,
               config=("-c", "user.name=" + LOGIN, "-c", f"user.email={BOT}+{LOGIN}@users.noreply.github.com"),
               extra={"GIT_AUTHOR_DATE": stamp, "GIT_COMMITTER_DATE": stamp})
    require(head == HEAD, "commit mismatch")
    return target


def settings():
    for name, value in {"APP_ID": APP, "INSTALLATION_ID": INSTALL, "BOT_ID": BOT,
                        "TARGET_REPOSITORY_ID": PROJECT}.items():
        require(os.getenv("TEMPLATES_SYNC_" + name) == str(value), "environment " + name)
    require(os.getenv("TEMPLATES_SYNC_APP_PRIVATE_KEY", "").strip(), "missing environment key")


def jwt():
    def encode(raw):
        return base64.urlsafe_b64encode(raw).rstrip(b"=")
    now = int(time.time())
    body = encode(b'{"alg":"RS256","typ":"JWT"}') + b"." + encode(
        json.dumps({"iat": now - 60, "exp": now + 300, "iss": str(APP)}).encode())
    with tempfile.NamedTemporaryFile() as message:
        message.write(body)
        message.flush()
        sig = run("openssl", "dgst", "-sha256", "-sign", "/dev/stdin", message.name,
                  operation="openssl dgst", stderr=subprocess.PIPE,
                  stdin=os.environ["TEMPLATES_SYNC_APP_PRIVATE_KEY"].encode()).stdout
    return (body + b"." + encode(sig)).decode()


def project(repo):
    return repo["id"] == PROJECT and repo["full_name"] == TARGET and repo["owner"]["id"] == OWNER


def check_repos(token):
    repos = api("/installation/repositories?per_page=2", token)
    require(repos["total_count"] == len(repos["repositories"]) == 1
            and project(repos["repositories"][0]), "installation must contain one target")


@contextmanager
def access(scope):
    auth = jwt()
    path = f"/app/installations/{INSTALL}"
    install = api(path, auth)
    require(install["id"] == INSTALL and install["app_id"] == APP and install["app_slug"] == SLUG
            and install["account"]["id"] == OWNER and install["suspended_at"] is None
            and install["repository_selection"] == "selected"
            and install["permissions"] == {**PUSH, **CREATE, "metadata": "read"}, "installation settings")
    payload = {"permissions": {**scope, "metadata": "read"}, "repository_ids": [PROJECT]}
    issued = api(path + "/access_tokens", auth, "POST", payload)
    token = issued["token"]
    try:
        remaining = datetime.fromisoformat(issued["expires_at"]) - datetime.now(timezone.utc)
        require(0 < remaining.total_seconds() <= 3660
                and issued["permissions"] == {**scope, "metadata": "read"}, "token scope or expiry")
        check_repos(token)
        yield token
    finally:
        api("/installation/token", token, "DELETE")


def state(token):
    repo = api(REPO, token)
    require(project(repo) and repo["default_branch"] == "main" and not repo["archived"]
            and api(REPO + "/git/ref/heads/main", token)["object"]["sha"] == BASE, "target moved")
    refs = api(REPO + "/git/matching-refs/heads/sync/templates", token)
    prs = api(REPO + "/pulls?state=all&head=y-writings:sync%2Ftemplates&per_page=2", token)
    require(len(refs) <= 1 and len(prs) <= 1, "ambiguous sync history")
    if refs:
        require(refs[0]["ref"] == REF and refs[0]["object"]["sha"] == HEAD, "foreign sync branch")
    if not prs:
        return "orphan" if refs else "new"
    pr = api(REPO + "/pulls/" + str(prs[0]["number"]), token)
    require(refs and pr["user"]["type"] == "Bot" and pr["user"]["id"] == BOT
            and pr["user"]["login"] == LOGIN and pr["state"] == "open" and not pr["draft"]
            and pr["title"] == TITLE and pr["auto_merge"] is None and pr["mergeable"] is True
            and project(pr["head"]["repo"]) and project(pr["base"]["repo"])
            and pr["head"]["ref"] == "sync/templates" and pr["base"]["ref"] == "main"
            and pr["head"]["sha"] == HEAD and pr["base"]["sha"] == BASE, "foreign or blocked PR")
    return "existing"


def push(target, token):
    auth = base64.b64encode(("x-access-token:" + token).encode()).decode()
    # Empty expected old SHA: the server must reject any replacement.
    git(target, "push", "--force-with-lease=" + REF + ":", URL, HEAD + ":" + REF,
        extra={"GIT_CONFIG_COUNT": "1", "GIT_CONFIG_KEY_0": "http.https://github.com/.extraheader",
               "GIT_CONFIG_VALUE_0": "Authorization: Basic " + auth})


def publish(target):
    preflight()
    with access(READ) as reader:
        initial = state(reader)
        if initial == "existing":
            print("Already open at", HEAD)
            return
        require(initial == "new", "orphan branch requires manual review")
        with access(PUSH) as writer:
            preflight()
            require(state(reader) == "new", "concurrent change")
            push(target, writer)
        with access(CREATE) as writer:
            preflight()
            require(state(reader) == "orphan", "unexpected post-push state")
            pr = api(REPO + "/pulls", writer, "POST", {
                "head": "sync/templates", "base": "main", "title": TITLE,
                "body": f"""# テンプレート同期の実証（マージ保留）

## Motivation

固定版の同期差分を 1 件で確認します。

Review one pinned template sync.

## What Changed

管理ファイル 7 件と適用記録を更新します。

Update seven managed files and the applied record.

## Verification

- Driftline の再計画とツリー照合を実施
- source `{SOURCE}` / base `{BASE}` / head `{HEAD}`

## PR diff statistics

<!-- pr-diff-statistics:start -->

_Statistics are added after the pull request is opened._

<!-- pr-diff-statistics:end -->""",
            })
            require(pr["head"]["sha"] == HEAD and pr["base"]["sha"] == BASE
                    and pr["user"]["id"] == BOT, "PR changed during creation")
        for _ in range(5):
            current = api(REPO + "/pulls/" + str(pr["number"]), reader)
            if current["mergeable"] is not None:
                break
            time.sleep(2)
        require(state(reader) == "existing", "verify created PR")
        print("Verified PR", int(pr["number"]), HEAD)


def main(mode):
    preflight()
    if mode == "preflight":
        print("Environment ready")
        return
    require(mode == "pilot", "unknown mode")
    settings()
    with tempfile.TemporaryDirectory() as directory:
        target = prepare(Path(directory))
        if target is None:
            print("No changes")
            return
        publish(target)


if __name__ == "__main__":
    try:
        main(sys.argv[1])
    except Hold as error:
        sys.exit("Hold: " + str(error))
    except Exception as error:
        # Do not include HTTP bodies, subprocess output or untrusted input.
        sys.exit("Hold: " + type(error).__name__)
