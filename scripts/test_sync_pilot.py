"""Offline tests: replace every network, signing and publishing boundary."""
import json
import os
import sys
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
import sync_pilot as p


class Pilot(unittest.TestCase):
    def setUp(self):
        event = tempfile.NamedTemporaryFile()
        self.addCleanup(event.close)
        event.write(b'{"inputs":{"confirmation":"pr-title-action@2d564de"}}')
        event.flush()
        self.env = {
            "GITHUB_REPOSITORY": p.CENTRAL, "GITHUB_REPOSITORY_ID": "1201016915",
            "GITHUB_EVENT_NAME": "workflow_dispatch", "GITHUB_REF": "refs/heads/main",
            "GITHUB_REF_PROTECTED": "true", "GITHUB_ACTOR_ID": str(p.OWNER),
            "GITHUB_RUN_ATTEMPT": "1", "GITHUB_EVENT_PATH": event.name,
            "GITHUB_WORKFLOW_REF": p.CENTRAL + "/.github/workflows/templates-sync-pilot.yaml@refs/heads/main",
            "GITHUB_SHA": "main-sha", "GITHUB_WORKFLOW_SHA": "main-sha", "GITHUB_TOKEN": "central",
            "TEMPLATES_SYNC_APP_ID": str(p.APP), "TEMPLATES_SYNC_INSTALLATION_ID": str(p.INSTALL),
            "TEMPLATES_SYNC_TARGET_REPOSITORY_ID": str(p.PROJECT), "TEMPLATES_SYNC_BOT_ID": str(p.BOT),
            "TEMPLATES_SYNC_APP_PRIVATE_KEY": "fixture",
        }
        self.enterContext(patch.dict(os.environ, self.env, clear=True))
        self.enterContext(patch.object(p, "api", self.api))
        self.enterContext(patch.object(p, "jwt", return_value="fixture"))
        self.enterContext(patch.object(p, "push", self.push))
        self.prepare = self.enterContext(patch.object(p, "prepare", return_value="target"))
        self.issued, self.revoked, self.writes = [], [], []
        self.repo = {"id": p.PROJECT, "full_name": p.TARGET, "owner": {"id": p.OWNER},
                     "default_branch": "main", "archived": False}
        self.refs, self.prs = [], []
        self.pr = {"number": 10, "user": {"type": "Bot", "id": p.BOT, "login": p.LOGIN},
                   "head": {"repo": self.repo, "ref": "sync/templates", "sha": p.HEAD},
                   "base": {"repo": self.repo, "ref": "main", "sha": p.BASE},
                   "title": p.TITLE, "auto_merge": None, "state": "open",
                   "draft": False, "mergeable": True}
        self.base, self.policy, self.count = p.BASE, "main", 1
        self.scope = {**p.PUSH, **p.CREATE, "metadata": "read"}
        self.reviewers = [{"type": "User", "reviewer": {"id": p.OWNER}}]
        self.extra = {}

    def push(self, target, token):
        self.assertEqual(self.issued[int(token)], p.PUSH)
        self.writes.append("push")
        self.refs.append({"ref": p.REF, "object": {"sha": p.HEAD}})

    def api(self, path, auth, method="GET", data=None):
        if path.startswith("/repos/" + p.CENTRAL):
            self.assertEqual(auth, "central")
            if path.endswith("/deployment-branch-policies"):
                return {"total_count": 1, "branch_policies": [{"name": self.policy, "type": "branch"}]}
            if path.endswith("/templates-sync-pilot"):
                if not self.policy:
                    raise p.Hold("404")
                return {"name": "templates-sync-pilot", "deployment_branch_policy": {"custom_branch_policies": True},
                        "protection_rules": [{"type": "required_reviewers", "reviewers": self.reviewers}]}
            if path.endswith("/main"):
                return {"object": {"sha": "main-sha"}}
            return {**self.repo, "id": 1201016915}
        if path == f"/app/installations/{p.INSTALL}":
            return {"id": p.INSTALL, "app_id": p.APP, "app_slug": p.SLUG,
                    "account": {"id": p.OWNER}, "suspended_at": None,
                    "repository_selection": "selected", "permissions": self.scope}
        if path.endswith("/access_tokens"):
            self.assertEqual(data["repository_ids"], [1516506438])
            permissions = data["permissions"].copy()
            self.assertEqual(permissions.pop("metadata"), "read")
            self.issued.append(permissions)
            return {"token": str(len(self.issued) - 1), "permissions": {**data["permissions"], **self.extra},
                    "expires_at": (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat()}
        if path == "/installation/token":
            self.assertEqual(method, "DELETE")
            self.revoked.append(int(auth))
            return
        if path.startswith("/installation/repositories"):
            return {"total_count": self.count, "repositories": [self.repo]}
        if method == "POST":
            self.assertEqual(path, p.REPO + "/pulls")
            self.assertEqual(self.issued[int(auth)], p.CREATE)
            self.assertEqual((data["head"], data["base"]), ("sync/templates", "main"))
            self.writes.append("pr")
            self.prs.append(self.pr)
            return self.pr
        self.assertEqual(method, "GET")
        self.assertEqual(self.issued[int(auth)], p.READ)
        if path == p.REPO:
            return self.repo
        if path.endswith("/heads/main"):
            return {"object": {"sha": self.base}}
        if "/matching-refs/" in path:
            return self.refs
        if "/pulls?" in path:
            return self.prs
        if path.endswith("/pulls/10"):
            return self.pr
        self.fail(path)

    def test_manual_dispatch_and_replay(self):
        p.main("preflight")
        self.assertFalse(self.issued)
        p.main("pilot")
        p.main("pilot")
        self.assertEqual(self.writes, ["push", "pr"])
        self.assertEqual(self.issued, [p.READ, p.PUSH, p.CREATE, p.READ])
        self.assertEqual(sorted(self.revoked), list(range(4)))

    def test_no_environment_or_wrong_branch_policy(self):
        for self.policy in (None, "*"):
            self.assertRaises(p.Hold, p.main, "preflight")
        self.assertFalse(self.issued)

    def test_empty_or_foreign_reviewers(self):
        for self.reviewers in ([], [{"type": "User", "reviewer": {"id": 1}}]):
            self.assertRaises(p.Hold, p.main, "preflight")
        self.assertFalse(self.issued)

    def test_missing_or_wrong_settings(self):
        for key in self.env:
            if key.startswith("TEMPLATES_SYNC_") or key in ("GITHUB_REF", "GITHUB_RUN_ATTEMPT", "GITHUB_SHA"):
                with patch.dict(os.environ, {key: ""}):
                    self.assertRaises(p.Hold, p.main, "pilot")
        self.prepare.assert_not_called()

    def test_unchanged(self):
        self.prepare.return_value = None
        p.main("pilot")
        self.assertFalse(self.issued)

    def test_installation_excess(self):
        self.scope["actions"] = "write"
        self.assertRaises(p.Hold, p.main, "pilot")
        self.assertFalse(self.issued)

    def test_revoke_on_bad_scope(self):
        self.extra = {"issues": "write"}
        self.assertRaises(p.Hold, p.main, "pilot")
        self.extra = {}
        self.count = 2
        self.assertRaises(p.Hold, p.main, "pilot")
        self.assertEqual(self.revoked, [0, 1])
        self.assertFalse(self.writes)

    def test_drift_or_orphan(self):
        self.base = "changed"
        self.assertRaises(p.Hold, p.main, "pilot")
        self.base = p.BASE
        for sha in ("foreign", p.HEAD):
            self.refs = [{"ref": p.REF, "object": {"sha": sha}}]
            self.assertRaises(p.Hold, p.main, "pilot")
        self.assertFalse(self.writes)

    def test_foreign_pr_or_conflict(self):
        p.main("pilot")
        for key, value in (("mergeable", False), ("state", "closed"), ("auto_merge", {})):
            with patch.dict(self.pr, {key: value}):
                self.assertRaises(p.Hold, p.main, "pilot")
        self.pr["user"]["id"] = 1
        self.assertRaises(p.Hold, p.main, "pilot")
        self.assertEqual(self.writes, ["push", "pr"])

    def test_git_stderr_and_private_push_errors(self):
        with patch.dict(os.environ, {"PATH": "/bin", "HOME": "/tmp"}):
            failed = SimpleNamespace(returncode=128, stdout=b"private stdout", stderr=b"private response")
            with patch.object(p.subprocess, "run", return_value=failed) as run:
                for command in ("init", "fetch", "push"):
                    with self.assertRaisesRegex(p.Hold, f"^git {command} exit 128$"):
                        p.git("target", command)
                    self.assertEqual(run.call_args.kwargs["stdout"], p.subprocess.PIPE)
                    self.assertEqual(run.call_args.kwargs["stderr"], p.subprocess.PIPE if command == "push" else None)
                run.side_effect = p.subprocess.TimeoutExpired(["git", "private"], 240, stderr=b"private")
                with self.assertRaisesRegex(p.Hold, "^git push: TimeoutExpired$"):
                    p.git("target", "push")

    def test_failed_driftline_without_json(self):
        with patch.dict(os.environ, {"PATH": "/bin", "HOME": "/tmp"}):
            failed = SimpleNamespace(returncode=1, stdout=b"", stderr=b"private token")
            with patch.object(p.subprocess, "run", return_value=failed) as run:
                with self.assertRaises(p.Hold) as error:
                    p.report("binary", "target", "update")
                self.assertEqual(str(error.exception),
                                 "driftline update exit 1. Review the pinned plan in an isolated checkout.")
                self.assertEqual(run.call_args.kwargs["stderr"], p.subprocess.PIPE)

    def test_plan_contract(self):
        changes = [{"status": "update", "path": path} for path in p.EXPECTED]
        obj = {"status": "safe", "commit": p.SOURCE, "changes": changes}
        def check(code, **fields):
            stdout = json.dumps({**obj, **fields})
            with patch.object(p, "run", return_value=SimpleNamespace(returncode=code, stdout=stdout)):
                return p.report("binary", "target", "plan")
        self.assertTrue(check(2))
        self.assertFalse(check(0, status="unchanged", changes=[]))
        self.assertRaises(p.Hold, check, 3, status="held")
        self.assertRaises(p.Hold, check, 1, status="error")
        self.assertRaises(p.Hold, check, 2, commit=p.BASELINE)
        self.assertRaises(p.Hold, check, 2, changes=changes[:-1])
        self.assertRaises(p.Hold, check, 2, changes=changes + [{"path": "x", "status": "remove"}])


class SubprocessDiagnostics(unittest.TestCase):
    def test_build_inherits_stderr_but_signing_keeps_key_errors_private(self):
        env = {"PATH": "/bin", "HOME": "/tmp", "TEMPLATES_SYNC_APP_PRIVATE_KEY": "fixture"}
        failed = SimpleNamespace(returncode=1, stdout=b"", stderr=b"fixture")
        with patch.dict(os.environ, env, clear=True), patch.object(p, "checkout"), \
                patch.object(p.subprocess, "run", return_value=failed) as run:
            with self.assertRaisesRegex(p.Hold, "^go build exit 1$"):
                p.prepare(Path("temporary"))
            self.assertIsNone(run.call_args.kwargs["stderr"])
            self.assertNotIn("TEMPLATES_SYNC_APP_PRIVATE_KEY", run.call_args.kwargs["env"])
            with self.assertRaisesRegex(p.Hold, "^openssl dgst exit 1$"):
                p.jwt()
            self.assertEqual(run.call_args.kwargs["stderr"], p.subprocess.PIPE)


if __name__ == "__main__":
    unittest.main()
