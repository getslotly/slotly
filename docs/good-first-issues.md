# Good first issue drafts

Ready to paste into GitHub issues at launch (label each `good first issue`, plus the extra labels shown).
Each one is small, self-contained, and verified against the code at the time of writing.

---

## 1. Hide "Continue with Google" when Google sign-in isn't configured
**Labels:** `good first issue`, `self-hosting`, `enhancement`

On a fresh self-hosted install, Google sign-in is disabled (`supabase/config.toml` →
`[auth.external.google] enabled = false`), but the login page still shows **Continue with Google**
(`src/app/login/login-client.tsx`, around line 845). Clicking it fails.

**Proposed fix:** add a `NEXT_PUBLIC_GOOGLE_AUTH_ENABLED` env var (default off when unset; document it
in `.env.example` and the README env table) and render the button and its divider only when it's `"true"`.
On the hosted version it will be set to `true`.

**Done when:** a fresh install shows only email/password sign-in, and setting the var brings the button back.

---

## 2. Don't link to `/pricing` on self-hosted installs
**Labels:** `good first issue`, `self-hosting`, `bug`

`/pricing` only exists on the hosted version (`src/lib/hosted.ts` → `HOSTED_ONLY_PATHS`), but the
dashboard still links to it, e.g. **Change plan** in `src/app/dashboard/settings/page.tsx` (line ~657).
On a self-hosted install that link is a 404.

**Proposed fix:** find every in-app link to `/pricing` (`grep -rn '"/pricing"' src`) and hide it when
`IS_HOSTED` is false (import from `@/lib/hosted`). The billing card can show a short
"Plans are managed by your administrator" note instead.

**Done when:** with `NEXT_PUBLIC_HOSTED` unset, no dashboard page links to `/pricing`.

---

## 3. Clear the remaining ESLint warnings
**Labels:** `good first issue`, `chore`

`npm run lint` passes with 0 errors and 8 warnings: unused variables and imports in
`src/app/api/event-types/[id]/route.ts`, `src/app/api/v1/event-types/[id]/route.ts`,
`src/app/api/v1/people/route.ts`, `src/app/dashboard/teams/[id]/analytics/page.tsx`,
`src/app/invite/[token]/page.tsx`, and `src/components/booking/week-grid.tsx`; an anonymous default export in
`postcss.config.mjs`; and an `<img>` in `src/app/[username]/[eventSlug]/page.tsx`.

**Done when:** `npm run lint` reports 0 warnings and `npm run typecheck` and `npm test` still pass.
For the `<img>`, either switch to `next/image` or add a one-line comment explaining why not.

---

## 4. Unit tests for username validation
**Labels:** `good first issue`, `tests`

`src/lib/username.ts` (`normalizeUsername`, `validateUsername`, `isReservedUsername`) decides which
public booking URLs people can claim, and it has no tests.

**Proposed fix:** add `src/lib/username.test.ts` (Vitest, same style as `src/lib/urls.test.ts`) covering
normalization (case, whitespace), length limits, allowed characters, and reserved names such as
`dashboard`, `api` and `login`.

**Done when:** `npm test` runs the new file and it covers every branch in `validateUsername`.

---

## 5. Round-trip tests for contacts CSV import/export
**Labels:** `good first issue`, `tests`

`src/lib/contacts-csv.ts` exports `serializeContactsCsv` and `parseContactsCsv` with no tests.
CSV edge cases (commas, quotes and newlines inside fields, a BOM, blank lines) are easy to get wrong.

**Proposed fix:** add `src/lib/contacts-csv.test.ts` with round-trip tests (serialize → parse gives the
same rows) and tests for the edge cases above. `src/lib/csv.test.ts` is a good template.

**Done when:** the tests pass. If one exposes a bug, fix it in the same PR or open an issue for it.

---

## 6. Show a hint when a new account has no availability yet
**Labels:** `good first issue`, `ux`

A new account offers no bookable times until the user opens **Dashboard → Availability** and clicks
**Save availability** once. Until then the public booking page shows an empty calendar with no
explanation, and people think booking is broken.

**Proposed fix:** on the dashboard overview and the event types page, when the user has zero
`availability` rows, show a callout linking to `/dashboard/availability` ("Set your working hours to
start taking bookings"). Keep it to a server component plus a Prisma `count`.

**Done when:** a brand-new account sees the callout, and it disappears after availability is saved.

---

## 7. Docker `HEALTHCHECK` for the app image
**Labels:** `good first issue`, `self-hosting`, `docker`

`scripts/scheduler.sh` polls `/api/status` in a loop until the app is up. A proper Docker health check
would let `docker compose` show health and let the scheduler use `depends_on: condition: service_healthy`.

**Proposed fix:** add a `HEALTHCHECK` to the `runner` stage of `Dockerfile` that requests
`http://127.0.0.1:3000/api/status` using Node's built-in `fetch` (the slim image has no curl), then
switch `scheduler` in `docker-compose.yml` to `depends_on: { app: { condition: service_healthy } }`.

**Done when:** `docker compose ps` shows the app as `healthy` and the scheduler starts after it.

---

## 8. Document the REST API's rate limits in the API docs page
**Labels:** `good first issue`, `documentation`

The public API is rate limited (`API_RATE_LIMIT_PER_MINUTE`, backed by Upstash when configured, otherwise
in memory), but `src/app/docs/api/page.tsx` doesn't mention limits, the 429 response, or which headers come back.

**Proposed fix:** read `src/lib/api-keys.ts` (default 120/min), `src/lib/rate-limit.ts` and the `/api/v1` handlers, then add a short
"Rate limits" section to the docs page with the default, the env var, and an example 429 response.

**Done when:** the section is accurate for both the Upstash and in-memory modes.
