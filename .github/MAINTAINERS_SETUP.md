# Maintainer setup checklist (GitHub settings)

One-time settings for the public `getslotly/slotly` repository. None of these can be set from files
in the repo; set them in the GitHub UI (or with `gh api`) right after the repo is created and
before announcing it.

## General (Settings → General)
- [ ] Description: "Open-source scheduling: booking pages, team round-robin, calendar sync." Website: https://getslotly.io
- [ ] Topics: `scheduling`, `calendar`, `booking`, `nextjs`, `supabase`, `self-hosted`, `calendly-alternative`
- [ ] Social preview image uploaded (1280×640)
- [ ] Features: Issues **on**, Discussions **on** (Q&A + Ideas categories), Wiki **off**, Projects optional
- [ ] Pull requests: allow **squash merging** only; default message "Pull request title and description"
- [ ] "Always suggest updating pull request branches" **on**
- [ ] "Automatically delete head branches" **on**

## Branch protection (Settings → Rules → Rulesets → New branch ruleset)
Target: default branch (`main`). Enforcement: Active.
- [ ] Restrict deletions; block force pushes
- [ ] Require a pull request before merging: 1 approval, dismiss stale approvals, require conversation resolution
- [ ] Require status checks to pass (strict, up to date with base). Select these after the first CI run:
  - [ ] `Lint, typecheck, test, build`
  - [ ] `Secret scan (full history)`
  - [ ] `CLAAssistant` (from `.github/workflows/cla.yml`)
- [ ] Bypass list: repository admins only (for emergencies), or nobody
- [ ] Do **not** protect the `cla-signatures` branch. The CLA workflow commits signatures there with `GITHUB_TOKEN`.
- **Where signatures live:** `signatures/version1/cla.json` on the `cla-signatures` branch. The `version1`
  folder is the record of CLA **Version 1.0**: each entry holds the signer's GitHub username and ID, the
  PR number, the comment ID and the date. When CLA.md gets a new version, change `path-to-signatures`
  in `cla.yml` to `signatures/versionN/cla.json` in the same commit, so every signature stays tied to
  the text it accepted. Back up this branch; it is the evidence of contributors' licenses.

## Actions (Settings → Actions → General)
- [ ] Actions permissions: allow GitHub-owned actions and actions you select. Allow
      `contributor-assistant/github-action@*` (CLA). CI uses only `actions/*` plus a checksum-verified gitleaks binary.
- [ ] Require approval for **all outside collaborators'** workflow runs (or at least first-time contributors)
- [ ] Workflow permissions: **Read repository contents** by default. `cla.yml` requests the write scopes it needs itself.
- [ ] "Allow GitHub Actions to create and approve pull requests": **off**

## Security (Settings → Security / Code security)
- [ ] Private vulnerability reporting **on** (SECURITY.md points reporters here and to security@getslotly.io)
- [ ] Dependency graph **on**; Dependabot alerts **on**; Dependabot security updates **on**
      (version updates come from `.github/dependabot.yml`)
- [ ] Secret scanning **on**, push protection **on**
- [ ] Code scanning: enable CodeQL **default setup** (JavaScript/TypeScript + Actions)
- [ ] Repository secrets: none needed for CI. Never add production keys to this repository.

## Labels (Issues → Labels)
- [ ] `good first issue`, `help wanted`, `bug`, `enhancement`, `documentation`, `question`
- [ ] `dependencies`, `github-actions`, `docker` (used by Dependabot; create them first or Dependabot skips labeling)
- [ ] `self-hosting`, `needs-triage`

## Community
- [ ] Settings → General → "Sponsorships": optional
- [ ] Check the Community Standards page (Insights → Community Standards) shows all green:
      README, CODE_OF_CONDUCT, CONTRIBUTING, LICENSE, SECURITY, issue templates, PR template
- [ ] Pin 2–3 issues: the self-hosting feedback thread and one or two `good first issue`s
- [ ] Create the issues from `docs/good-first-issues.md` and label them

## Access
- [ ] 2FA required for the org (Org settings → Authentication security)
- [ ] Maintainers listed in `.github/workflows/cla.yml` allowlist (currently: jamshedq)
- [ ] Base permission for org members: **Read**
