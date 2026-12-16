#!/usr/bin/env bash
# Fails when a `uses:` line in .github/workflows/*.yml or .github/actions/**/action.yml refers to
# anything that is not pinned to a full 40-hex commit SHA (a trailing `# vX.Y.Z` comment is fine).
# Allowed without a SHA: local references (`./...`) and reusable workflows of this repository
# (`suhanr/academy/...`). `docker://` references must carry an @sha256 digest.
# Usage: bash deploy/check-pinned-actions.sh [root-dir]   (default: the repository root)
# Prints OK and exits 0 only if every reference is pinned.
set -euo pipefail

root="${1:-$(dirname "$0")/..}"
cd "$root"

shopt -s nullglob globstar
files=(.github/workflows/*.yml .github/workflows/*.yaml .github/actions/**/action.yml .github/actions/**/action.yaml)
if ((${#files[@]} == 0)); then
  echo "FAIL: no workflow files found under $PWD/.github" >&2
  exit 1
fi

bad=0
count=0
for file in "${files[@]}"; do
  lineno=0
  while IFS= read -r line || [[ -n $line ]]; do
    lineno=$((lineno + 1))
    # `uses:` as a mapping key, optionally after a `- ` list marker; comment lines never match.
    [[ $line =~ ^[[:space:]]*(-[[:space:]]+)?uses:[[:space:]]*(.*)$ ]] || continue
    ref="${BASH_REMATCH[2]}"
    ref="${ref%%#*}" # drop a trailing comment
    ref="${ref%"${ref##*[![:space:]]}"}"
    ref="${ref#\"}"
    ref="${ref%\"}"
    ref="${ref#\'}"
    ref="${ref%\'}"
    count=$((count + 1))
    case $ref in
      ./*) continue ;;
      suhanr/academy/*) continue ;;
      docker://*)
        [[ $ref =~ @sha256:[0-9a-f]{64}$ ]] && continue
        ;;
      *)
        [[ $ref =~ ^[A-Za-z0-9._-]+/[A-Za-z0-9._/-]+@[0-9a-f]{40}$ ]] && continue
        ;;
    esac
    printf 'FAIL: %s:%d: not pinned to a commit SHA: %s\n' "$file" "$lineno" "$ref" >&2
    bad=$((bad + 1))
  done <"$file"
done

if ((bad > 0)); then
  echo "FAIL: $bad unpinned reference(s) (checked $count)" >&2
  exit 1
fi
echo "OK: $count action reference(s) checked, all pinned or local"
