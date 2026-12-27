#!/usr/bin/env bash
# All checks of this repo, the same here and in CI. This file belongs to the repo: add its own steps.
set -euo pipefail
cd "$(dirname "$0")/.."

need() {
  command -v "$1" >/dev/null 2>&1 && return
  echo "$1 is missing. Install it: $2" >&2
  exit 1
}

# Dummy values, never real ones: tests and build need no secret, and these win over a local .env file.
export DATABASE_URL=postgres://ci:ci@localhost:5432/ci
export DEEPSEEK_API_KEY=ci-dummy
export TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA
export NEXT_PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000AA
export SESSION_SECRET=ci-dummy-session-secret-32-chars-minimum
export VISITOR_KEY_SECRET=ci-dummy-visitor-secret-32-chars-minimum
export CRON_SECRET=ci-dummy-cron-secret-32-chars-minimum

need pnpm "mise install"
(
  pnpm install --frozen-lockfile
  pnpm run check
  pnpm run scene:size
  pnpm run typecheck
  pnpm run test
  pnpm run build
)
