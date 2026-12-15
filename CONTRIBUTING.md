# Contributing to Slotly

Thanks for your interest in improving Slotly! Bug reports, docs fixes, and code contributions are all
welcome. This guide covers how to get set up and how we work.

By participating you agree to follow our [Code of Conduct](CODE_OF_CONDUCT.md).

## Before you start: the CLA

**All code contributions require signing our [Contributor License Agreement (CLA)](CLA.md).** It's a
one-time step done from your pull request (no paperwork):

1. Open your pull request.
2. The CLA Assistant bot will comment and ask you to sign.
3. Reply on the PR with exactly:
   `I have read the CLA Document and I hereby sign the CLA`

That signature covers all your future contributions too.

**Why we ask for a CLA:** Slotly is open source under the AGPL-3.0, and we also offer a
[commercial license](COMMERCIAL-LICENSE.md) to companies that can't use AGPL software. Revenue from
commercial licenses and the hosted service funds Slotly's development. To offer both licenses, we
need the right to distribute every part of the codebase under both. The CLA grants that right. You keep
the copyright to your work and remain free to use it however you like, and we commit to keeping your
contributions available as open source in the project.

## Reporting bugs and requesting features

- **Bugs:** open an issue using the *Bug report* template. Include steps to reproduce, what you
  expected, and what happened.
- **Features:** open an issue using the *Feature request* template, or start a Discussion first for
  bigger ideas.
- **Security issues:** don't open a public issue. See [SECURITY.md](SECURITY.md).

For anything larger than a small fix, please open an issue first so we can agree on the approach
before you spend time on it.

## Development setup

Requirements: **Node.js 22+** (24 recommended; see `.nvmrc`), **npm**, and a **Supabase** project (the free tier is fine).

```bash
git clone https://github.com/getslotly/slotly.git slotly
cd slotly
npm ci
cp .env.example .env     # use .env, not .env.local: Prisma only reads .env
```

Then follow the **Self-hosting quickstart** in the [README](README.md) to set up the database and run
migrations. Once that's done:

```bash
npm run dev                    # http://localhost:3000
```

Useful commands:

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm test` | Run the unit tests (Vitest) |
| `npx tsc --noEmit` | Type-check |
| `npm run lint` | Lint |
| `npm run db:generate` | Regenerate the Prisma client after editing `prisma/schema.prisma` |
| `npm run db:migrate` | Create and apply a new Prisma migration in development |
| `npm run db:studio` | Browse your local database |

Never commit `.env*` files or real credentials. Only `.env.example` (placeholders) is tracked.

## Branches and commits

`npm install` turns on a git pre-commit hook (`.githooks/pre-commit`) that runs the typecheck, the
tests and a [gitleaks](https://github.com/gitleaks/gitleaks#installing) scan of your staged changes,
and blocks the commit if any of them fail. Install gitleaks once before your first commit. CI runs the
same checks on every pull request.

- Fork the repo and create a branch from `main`:
  - `fix/<short-description>` for bug fixes
  - `feat/<short-description>` for features
  - `docs/<short-description>` for documentation
  - `chore/<short-description>` for tooling, dependencies, refactors
- Keep commits focused, and write messages in the imperative mood: `Fix timezone offset in week view`.
- Rebase on the latest `main` before opening your PR, if needed.

## Pull requests

1. Keep each PR focused on one change. Smaller PRs get reviewed faster.
2. Fill in the pull request template.
3. Make sure these pass locally:
   ```bash
   npx tsc --noEmit
   npm run lint
   npm test
   ```
4. Add or update tests for behavior changes.
5. If you change the database schema, include a Prisma migration (`npm run db:migrate`).
6. If you add an environment variable, document it in `.env.example` with a comment.
7. For UI changes, include before/after screenshots.
8. Sign the CLA when the bot asks (first contribution only).

A maintainer will review your PR. We may ask for changes. That's a normal part of the process, not a
rejection.

## Trademark

The code is open, but the Slotly name and logo are not. If you plan to distribute a fork, please read
[TRADEMARK.md](TRADEMARK.md).

## Questions

Open a Discussion on GitHub, or email **hello@getslotly.io**.
