#!/usr/bin/env bash
# Proves gitleaks flags a fake key, then proves this repo does not contain one.
# The fake key is written outside the repo and is never committed.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VERSION="8.30.1"
BIN="${GITLEAKS_BIN:-/tmp/gitleaks}"

if ! command -v "$BIN" >/dev/null 2>&1 && [[ ! -x "$BIN" ]]; then
  archive="/tmp/gitleaks_${VERSION}.tar.gz"
  curl -fsSL -o "$archive" \
    "https://github.com/gitleaks/gitleaks/releases/download/v${VERSION}/gitleaks_${VERSION}_linux_x64.tar.gz"
  tar -xzf "$archive" -C /tmp gitleaks
  BIN="/tmp/gitleaks"
fi

probe="$(mktemp -d)"
trap 'rm -rf "$probe"' EXIT
# Generated here, never stored. The AWS documentation example is allowlisted,
# so a fixed sample string would not prove the scanner is working.
# head closes the pipe early; don't let that abort the script.
set +o pipefail
id="AKIA$(tr -dc 'A-Z2-7' < /dev/urandom | head -c 16)"
secret="$(tr -dc 'A-Za-z0-9' < /dev/urandom | head -c 40)"
set -o pipefail
printf 'aws_access_key_id = %s\naws_secret_access_key = %s\n' "$id" "$secret" > "$probe/leak.txt"

if "$BIN" detect --no-git --source "$probe" --redact --exit-code 1 >/tmp/gitleaks-probe.log 2>&1; then
  echo "gitleaks did not flag the fake key" >&2
  cat /tmp/gitleaks-probe.log >&2
  exit 1
fi
echo "gitleaks flagged the fake key (expected)"

"$BIN" detect --source "$ROOT" --redact --exit-code 1
echo "gitleaks found no secrets in the repo"
