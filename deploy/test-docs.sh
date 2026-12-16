#!/usr/bin/env bash
# Checks the owner guide (Bangla) and the operator runbook against the repo:
#   - both files exist and are not empty
#   - the guide has a heading "## ধাপ N:" for each of the 11 steps, in order, plus the mandatory
#     sections (do not touch / if something goes wrong)
#   - every secret the workflows read (secrets.X) is named in the guide, and every UPPER_CASE name
#     written in backticks in either document exists somewhere in deploy/ or .github/
#   - every workflow name, ops action and ops input named in the guide exists in ops.yml/deploy.yml
#   - every relative link and every repo path in backticks exists
#   - no real-looking secret (GitHub tokens, private keys, SMTP URL with a real password)
# Prints OK and exits 0 only if every check holds. Needs only bash, grep, sed, awk, sort.
# shellcheck disable=SC2016 # backticks inside single quotes are literal markdown backticks here
set -euo pipefail
export LC_ALL=C.UTF-8

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
GUIDE="$ROOT/docs/deploy-guide-bn.md"
RUNBOOK="$ROOT/docs/ops-runbook.md"
DEPLOY_YML="$ROOT/.github/workflows/deploy.yml"
OPS_YML="$ROOT/.github/workflows/ops.yml"

failures=0
fail() {
  printf 'FAIL: %s\n' "$1" >&2
  failures=$((failures + 1))
}

for f in "$GUIDE" "$RUNBOOK" "$DEPLOY_YML" "$OPS_YML"; do
  [[ -s $f ]] || fail "missing or empty: ${f#"$ROOT"/}"
done
if ((failures)); then
  printf '%d check(s) failed\n' "$failures" >&2
  exit 1
fi

# --- 1. the 11 step headings, in order -----------------------------------------------------------
prev=0
for n in 1 2 3 4 5 6 7 8 9 10 11; do
  line="$(grep -n "^## ধাপ $n:" "$GUIDE" | head -n 1 | cut -d: -f1 || true)"
  if [[ -z $line ]]; then
    fail "guide has no heading '## ধাপ $n:'"
  elif ((line <= prev)); then
    fail "guide step $n is out of order"
  else
    prev=$line
  fi
done
grep -q '^## .*ছুঁবেন না' "$GUIDE" || fail "guide has no 'do not touch' section (heading containing 'ছুঁবেন না')"
grep -q '^## .*সমস্যা' "$GUIDE" || fail "guide has no 'if something goes wrong' section (heading containing 'সমস্যা')"
# Every step needs a "how you know it worked" line.
checks="$(grep -c '^✅' "$GUIDE" || true)"
((checks >= 11)) || fail "guide has $checks '✅' check lines, expected at least 11 (one per step)"

# --- 2. mandatory content of the guide -------------------------------------------------------------
need() {
  grep -qF -- "$1" "$GUIDE" || fail "guide does not mention: $1"
}
for term in 200.234.46.56 'Full (strict)' read:packages bootstrap-root.sh sha256sum \
  '/api/health' 'Always Use HTTPS' 'Bot Fight Mode' '/login' '/register' fail2ban \
  'su -s /bin/bash - academy' 'Settings' 'Environments' 'production' 'main' \
  'DNS only' 'certbot renew --cert-name academy.suhanurrahman.com --dry-run' '/.well-known/acme-challenge/' \
  'Rocket Loader' 'Web Analytics' 'Email Address Obfuscation' 'Cache Everything' \
  'Re-run failed jobs' 'run provision first' 'RESULT: not-changed' 'Deploy / ci' 'Trivy' 'Docker Hub'; do
  need "$term"
done
# Order of the first rollout: merge (step 5) comes before provision (step 6); the stale advice is gone.
grep -q '^## ধাপ 5:.*merge' "$GUIDE" || fail "guide step 5 must be the merge step"
grep -q '^## ধাপ 6:.*provision' "$GUIDE" || fail "guide step 6 must be the provision step"
if grep -q 'Re-run all jobs চাপুন' "$GUIDE" && ! grep -q 'Re-run all jobs চাপবেন না' "$GUIDE"; then
  fail "guide tells the owner to use Re-run all jobs"
fi
for term in 'certbot renew --cert-name academy.suhanurrahman.com --dry-run' '/.well-known/acme-challenge/' 'Rocket Loader' \
  'Cache Everything' 'Deploy / ci' 'Docker Hub' 'RESULT: not-changed'; do
  grep -qF -- "$term" "$RUNBOOK" || fail "runbook does not mention: $term"
done
# Dev setup: the inline-password form must not claim to stay out of history or ps.
DEVSETUP="$ROOT/docs/dev-setup.md"
grep -qF 'read -rs ADMIN_PASSWORD' "$DEVSETUP" || fail "dev-setup lacks the read -rs ADMIN_PASSWORD recipe"
! grep -qE 'stays out of shell *$|so it stays out of shell' "$DEVSETUP" || fail "dev-setup still claims the inline password stays out of shell history"

# --- 3. secret names -------------------------------------------------------------------------------
mapfile -t workflow_secrets < <(grep -ho 'secrets\.[A-Z][A-Z0-9_]*' "$DEPLOY_YML" "$OPS_YML" | sed 's/^secrets\.//' | sort -u)
((${#workflow_secrets[@]} >= 8)) || fail "expected at least 8 secrets in the workflows, found ${#workflow_secrets[@]}"
for s in "${workflow_secrets[@]}"; do
  [[ $s == GITHUB_TOKEN ]] && continue
  grep -qF -- "$s" "$GUIDE" || fail "guide does not name the secret $s that the workflows read"
  grep -qF -- "$s" "$RUNBOOK" || fail "runbook does not name the secret $s that the workflows read"
done
# The brief's list must still be what the workflows read. SMTP_URL and MAIL_FROM are optional
# (email is off until the owner turns it on), so they are checked separately below.
for s in SSH_HOST SSH_PRIVATE_KEY SSH_KNOWN_HOSTS GHCR_USER GHCR_TOKEN SMTP_URL MAIL_FROM ADMIN_PASSWORD; do
  grep -qx "$s" <<<"$(printf '%s\n' "${workflow_secrets[@]}")" || fail "workflows no longer read the secret $s"
done
# Optional mail secrets: the guide must say how to turn email on later, and must not list them as
# required rows in the secrets table.
grep -q '^## ধাপ 2:.*ইমেইল পরে চালু' "$GUIDE" || fail "guide step 2 must be the 'ইমেইল পরে চালু করব' section"
for s in SMTP_URL MAIL_FROM; do
  ! grep -q "^| \`$s\` |" "$GUIDE" || fail "guide lists the optional secret $s in the required secrets table"
  grep -qF -- "$s" "$GUIDE" || fail "guide does not explain the optional secret $s"
done
grep -q 'MAIL_TRANSPORT=disabled' "$ROOT/deploy/provision.sh" || fail "provision.sh no longer writes MAIL_TRANSPORT=disabled"
grep -q '(optional)' <(grep -E '^\| `(SMTP_URL|MAIL_FROM)`' "$RUNBOOK") || fail "runbook must mark SMTP_URL/MAIL_FROM as optional"

# Every UPPER_SNAKE name in backticks must exist in deploy/ or .github/ (typo guard).
for doc in "$GUIDE" "$RUNBOOK"; do
  while IFS= read -r name; do
    [[ -n $name ]] || continue
    grep -rqF -- "$name" "$ROOT/deploy" "$ROOT/.github" "$ROOT/prisma" "$ROOT/src" 2>/dev/null ||
      fail "${doc#"$ROOT"/}: \`$name\` is not found in deploy/, .github/, prisma/ or src/"
  done < <(grep -o '`[A-Z][A-Z0-9]*_[A-Z0-9_]*`' "$doc" | tr -d '`' | sort -u)
done

# --- 4. workflow names, ops actions and inputs ----------------------------------------------------
grep -q '^name: Deploy$' "$DEPLOY_YML" || fail "deploy.yml is no longer named 'Deploy'"
grep -q '^name: Ops$' "$OPS_YML" || fail "ops.yml is no longer named 'Ops'"
for doc in "$GUIDE" "$RUNBOOK"; do
  grep -qF 'Ops' "$doc" || fail "${doc#"$ROOT"/} does not mention the Ops workflow"
  grep -qF 'Deploy' "$doc" || fail "${doc#"$ROOT"/} does not mention the Deploy workflow"
done
mapfile -t ops_actions < <(awk '/^      action:/{f=1} f&&/^          - /{print $2} /^      tag:/{f=0}' "$OPS_YML")
((${#ops_actions[@]} >= 5)) || fail "could not read the ops actions from ops.yml"
for a in "${ops_actions[@]}"; do
  grep -qF -- "$a" "$GUIDE" || fail "guide does not mention the ops action '$a'"
  grep -qF -- "$a" "$RUNBOOK" || fail "runbook does not mention the ops action '$a'"
done
for input in tag lines admin_name admin_email; do
  grep -q "^      $input:" "$OPS_YML" || fail "ops.yml has no input '$input'"
done
for input in admin_name admin_email tag; do
  grep -qF -- "$input" "$GUIDE" || fail "guide does not mention the ops input '$input'"
done
# Inputs named in backticks as `input: x` style are not used; instead check the ones the docs list.
for doc in "$GUIDE" "$RUNBOOK"; do
  while IFS= read -r name; do
    [[ -n $name ]] || continue
    grep -q "^      $name:" "$OPS_YML" || fail "${doc#"$ROOT"/}: ops input \`$name\` does not exist in ops.yml"
  done < <(grep -o '`input:[a-z_]*`' "$doc" | sed 's/`input://; s/`//' | sort -u)
done

# --- 5. links and paths exist ----------------------------------------------------------------------
exists_somewhere() { # a bare file name used in prose
  local name="$1"
  [[ -e $ROOT/$name || -e $ROOT/deploy/$name || -e $ROOT/.github/workflows/$name || -e $ROOT/deploy/nginx/$name ]]
}
for doc in "$GUIDE" "$RUNBOOK"; do
  rel="${doc#"$ROOT"/}"
  dir="$(dirname -- "$doc")"
  # Markdown links [text](target)
  while IFS= read -r target; do
    [[ -n $target ]] || continue
    case $target in
      http://* | https://* | mailto:* | '#'*) continue ;;
    esac
    target="${target%%#*}"
    [[ -e $dir/$target ]] || fail "$rel: link target does not exist: $target"
  done < <(grep -o ']([^)]*)' "$doc" | sed 's/^](//; s/)$//')
  # Backticked repo paths and script / workflow file names
  while IFS= read -r tok; do
    [[ -n $tok ]] || continue
    case $tok in
      deploy/* | docs/* | .github/* | prisma/* | src/* | scripts/* | e2e/* | tests/*)
        path="${tok%%[ ,;)]*}"
        [[ $path == *'*'* || -e $ROOT/$path ]] || fail "$rel: path does not exist: $path"
        ;;
      *'*'* | /* | ~* | */* | *' '*) ;; # server paths, URLs and commands are not repo paths
      *.sh | *.yml | *.conf | *.env | *.md)
        # file names that exist only on the server
        case $tok in
          academy-bootstrap.sh | entry.sh | .env | authorized_keys | remote-deploy.sh | lib.sh | docker-compose.yml) ;;
          *) exists_somewhere "$tok" || fail "$rel: file does not exist in the repo: $tok" ;;
        esac
        ;;
    esac
  done < <(grep -o '`[^`]*`' "$doc" | tr -d '`' | sort -u)
done
# The server-only names above must really be repo files too, except the root-pasted copy and .env.
for f in entry.sh remote-deploy.sh lib.sh docker-compose.yml ops.sh provision.sh preflight.sh bootstrap-root.sh test-docs.sh; do
  [[ -e $ROOT/deploy/$f ]] || fail "deploy/$f does not exist"
done

# --- 6. no real secrets ------------------------------------------------------------------------------
for doc in "$GUIDE" "$RUNBOOK"; do
  rel="${doc#"$ROOT"/}"
  grep -nE 'ghp_[A-Za-z0-9]{10,}|gho_[A-Za-z0-9]{10,}|ghs_[A-Za-z0-9]{10,}|github_pat_[A-Za-z0-9_]{10,}' "$doc" >&2 &&
    fail "$rel contains something that looks like a GitHub token"
  grep -n 'BEGIN OPENSSH PRIVATE KEY\|BEGIN RSA PRIVATE KEY\|BEGIN PRIVATE KEY' "$doc" >&2 &&
    fail "$rel contains a private key header"
  grep -nE 'AKIA[0-9A-Z]{16}|xkeysib-[A-Za-z0-9-]{20,}|-----BEGIN' "$doc" >&2 &&
    fail "$rel contains a key-like string"
  while IFS= read -r url; do
    [[ -n $url ]] || continue
    pass="${url#*://}"
    pass="${pass%%@*}"
    pass="${pass#*:}"
    # Only obvious placeholders are allowed as the password part.
    [[ $pass =~ ^(<[^>]*>|[A-Z_]+|PASSWORD|password|PASS|xxx+|\.\.\.|…|SMTP_[A-Za-z_]+|SMTP-[A-Za-z-]+)$ ]] ||
      fail "$rel: SMTP URL with a real-looking password: ${url%%:*}://...:<hidden>@..."
  done < <(grep -oE 'smtps?://[^ `"]+:[^ `"@]+@[^ `"]+' "$doc" | sort -u)
done

if ((failures)); then
  printf '%d check(s) failed\n' "$failures" >&2
  exit 1
fi
echo OK
