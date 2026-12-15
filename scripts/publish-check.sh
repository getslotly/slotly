#!/bin/sh
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (c) 2026 AZR Tech-Solutions, LLC
# Pre-publish gate for the public repository. Run it from the root of the exported tree
# (the directory you are about to push), not from a private working copy.
#
#   sh scripts/publish-check.sh /path/to/private-denylist.txt
#
# The denylist is a file you keep OUTSIDE the public repo: one case-insensitive extended regex
# per line (private domains, project refs, account names, personal emails …). Lines starting
# with # are ignored; a "file:<path>" line names an internal file that must not be in the tree. Exits non-zero if anything fails.
set -u
DENYLIST="${1:-}"
fail=0
bad() { echo "FAIL: $*"; fail=1; }
ok() { echo "ok:   $*"; }

[ -n "$DENYLIST" ] && [ -f "$DENYLIST" ] || { echo "usage: sh scripts/publish-check.sh <denylist-file>"; exit 2; }

# 1. History: the public repo must start from exactly one commit, with no remotes but the public one.
if git rev-parse --git-dir >/dev/null 2>&1; then
  n=$(git rev-list --all --count)
  [ "$n" -le 1 ] && ok "git history has $n commit(s)" || bad "git history has $n commits; publish a single fresh commit"
  git log --format='%ae' --all | grep -qiE '@gmail\.com|@yahoo\.|@outlook\.|@hotmail\.' \
    && bad "a commit uses a personal email address; use a noreply address" || ok "commit author emails"
fi

# 2. Internal-only files must not be present: the usual ones, plus any "file:<path>" lines in the denylist.
internal=$(sed -n 's/^file://p' "$DENYLIST")
for f in RELEASE_PLAN.md legal-drafts .env .env.local $internal; do
  [ -e "$f" ] && bad "internal file present: $f" || true
done
ok "internal files checked"

# 3. Unfilled template placeholders: an upper-case name in double braces (not JSX style={{…}} or ${{ … }}).
hits=$(grep -rnE '\{\{[A-Z][A-Z_ /]+\}\}' . --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=.next \
  | grep -v 'src/app/docs/zapier-make/page.tsx' || true)
[ -z "$hits" ] && ok "no template placeholders" || { bad "template placeholders left:"; echo "$hits"; }

# 4. Private strings from the denylist.
pattern=$(grep -vE '^\s*(#|$)|^file:' "$DENYLIST" | paste -sd'|' -)
if [ -n "$pattern" ]; then
  hits=$(grep -rniE "$pattern" . --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=.next || true)
  [ -z "$hits" ] && ok "no denylisted strings" || { bad "denylisted strings found:"; echo "$hits" | cut -c1-160; }
fi

# 5. Secret scan of the working tree (and history, if any).
if command -v gitleaks >/dev/null 2>&1; then
  gitleaks dir . --config .gitleaks.toml --redact --no-banner >/dev/null 2>&1 && ok "gitleaks (tree)" || bad "gitleaks found secrets in the tree"
  if git rev-parse --git-dir >/dev/null 2>&1 && git rev-parse HEAD >/dev/null 2>&1; then
    gitleaks git . --config .gitleaks.toml --redact --no-banner >/dev/null 2>&1 && ok "gitleaks (history)" || bad "gitleaks found secrets in history"
  fi
else
  bad "gitleaks is not installed"
fi

[ "$fail" -eq 0 ] && echo "PUBLISH CHECK PASSED" || echo "PUBLISH CHECK FAILED"
exit "$fail"
