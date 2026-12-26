# Release

## Commands
Run them in this order. Stop at the first one that fails.

1. Version: name the file that holds the version number, and set it there.
2. Commit and push the version.
3. Checks: `bash scripts/check.sh` and `bash scripts/audit.sh`.
4. Smoke test: the command that starts the built program and runs its main function once.
5. Manual list below, when the change touches one of its checks.
6. Tag: merge `dev` into `main`, push, then `git tag -a v1.2.3 -m "v1.2.3" origin/main` and `git push origin v1.2.3`.
7. Build: the commands that build and publish what users get.

A pushed tag is never moved or reused; a fix gets the next patch version.

## Manual list
At most 10 checks that need ears, eyes or hardware; everything else belongs in `scripts/check.sh`. A person does
them. A release waits for a check only when the change since the last tag touches its files; the release notes name the checks
that were skipped.

| # | Do | Expect | Files |
|---|---|---|---|
