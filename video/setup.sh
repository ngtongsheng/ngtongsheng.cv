#!/usr/bin/env bash
# One-time, machine-wide setup for the explainer kit. Safe to re-run.
set -euo pipefail

VENV="$HOME/.local/share/video-kit/venv"
HYPERFRAMES="hyperframes@0.10.15"

# Kokoro needs espeak-ng for out-of-dictionary words.
if ! command -v espeak-ng >/dev/null 2>&1; then
  brew install espeak-ng
fi

# Kokoro supports Python 3.10-3.12 only. Prefer Homebrew's 3.12: mise 2026.6's
# sigstore attestation check rejects current python-build-standalone releases.
if [ -x /opt/homebrew/opt/python@3.12/bin/python3.12 ]; then
  PYTHON=/opt/homebrew/opt/python@3.12/bin/python3.12
else
  mise install python@3.12
  PYTHON="$(mise where python@3.12)/bin/python3.12"
fi

if [ ! -x "$VENV/bin/python" ]; then
  mkdir -p "$(dirname "$VENV")"
  "$PYTHON" -m venv "$VENV"
fi

"$VENV/bin/python" -m pip install --quiet --upgrade pip
"$VENV/bin/python" -m pip install --quiet "kokoro==0.9.4" "soundfile==0.14.0" "pytest==9.2.0"

# Downloads the model weights on first run; later runs hit the cache.
"$VENV/bin/python" -c "
from kokoro import KPipeline
list(KPipeline(lang_code='a', repo_id='hexgrad/Kokoro-82M')('Setup check.', voice='af_heart'))
"

npx -y "$HYPERFRAMES" --version

echo "setup ok"
