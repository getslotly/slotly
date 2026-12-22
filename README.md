<div align="center">

# Slotly

**Scheduling that shows guests their best times at a glance: booking links, team scheduling, and calendar sync, without the back-and-forth.**

![Slotly screenshot](docs/screenshot.png)

[**Try Slotly free at getslotly.io →**](https://getslotly.io)

[Features](#features) · [Self-hosting](#self-hosting-quickstart) · [License](#license) · [Contributing](#contributing)

</div>

---

## ☁️ The fastest way to use Slotly: the hosted version

**The fastest way to use Slotly is the hosted version at [getslotly.io](https://getslotly.io)**, with no
servers, updates, or security patching to manage. Sign up and share your first booking link in about
a minute. Calendar connections, email delivery, backups, and upgrades are handled for you.

<p align="center">
  <a href="https://getslotly.io"><strong>Get started at getslotly.io</strong></a>
</p>

Prefer to run it yourself? Slotly is open source. Read on.

---

## Features

- **Booking links.** Personal links with custom slugs, durations, buffers, minimum notice, booking
  windows, daily limits, custom questions, and location options (in person, phone, Google Meet, Zoom).
- **Smart availability.** Weekly hours, date ranges, date overrides, priority windows, ranked "best
  time" suggestions, and time-zone-safe slot generation.
- **Calendar sync.** Google Calendar free/busy, event creation, Meet links, and cleanup on cancellation.
  Outlook (Microsoft Graph) support, plus an ICS subscription feed for Apple, Outlook, and Google
  Calendar.
- **Guest calendar overlay.** Guests can overlay their own calendar to spot mutual free time.
- **Teams.** Members, invites, roles, round-robin and collective event types, and a shared team calendar.
- **More booking types.** One-off links, meeting polls, and routing forms.
- **People CRM.** Contacts, notes, CSV import and export.
- **Analytics.** Page views, booking conversion, and source/referrer attribution.
- **Developer platform.** API keys, REST API, signed webhooks with delivery logs and retries.
- **Payments (optional).** Stripe checkout and paid bookings via Stripe Connect.
- **Notifications.** Email via Resend, optional SMS reminders via Twilio.
- **Privacy and security.** Audit logs, account export, data-retention jobs, and rate limiting.

Built with Next.js (App Router), TypeScript, Tailwind CSS, Prisma, and Supabase (Postgres, Auth, Storage).

---

## Self-hosting quickstart

This gets Slotly running on your machine in about 5 minutes, using a local Supabase stack.

Self-hosted installs include every feature for every account. Plans and billing apply only to the hosted
service at getslotly.io.

### Prerequisites

- **Node.js 22+** (24 recommended; see `.nvmrc`) and npm
- **Docker** (Docker Desktop, OrbStack, or similar) for the local Supabase stack
- **Supabase CLI**: `brew install supabase/tap/supabase`, or see
  [the install guide](https://supabase.com/docs/guides/local-development/cli/getting-started)

### 1. Clone and install

```bash
git clone https://github.com/getslotly/slotly.git slotly
cd slotly
npm ci
```

### 2. Start Supabase

```bash
supabase start
```

The first run downloads the Supabase containers, which takes a few minutes. When it finishes, print
the local URLs and keys:

```bash
supabase status -o env
```

### 3. Configure environment variables

```bash
cp .env.example .env
```

Use `.env` (not `.env.local`) so both Next.js and the Prisma CLI read it. Fill in these values from
`supabase status -o env`:

| `.env` variable | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `API_URL` (normally `http://127.0.0.1:54321`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `ANON_KEY` |
| `SUPABASE_SERVICE_ROLE_KEY` | `SERVICE_ROLE_KEY` |
| `DATABASE_URL` | `postgresql://postgres:postgres@127.0.0.1:54322/postgres` |
| `DIRECT_URL` | `postgresql://postgres:postgres@127.0.0.1:54322/postgres` |
| `CRON_SECRET` | output of `openssl rand -base64 48` |
| `GUEST_CALENDAR_COOKIE_SECRET` | output of `openssl rand -base64 48` (a different value) |

Leave `NEXT_PUBLIC_MARKETING_URL` and `NEXT_PUBLIC_BOOKING_URL` as `http://localhost:3000`. (If you
change the port, change both.) Everything else is optional. The "Continue with Google" button needs
Google sign-in enabled in `supabase/config.toml`; use email and password until you do. Each variable is documented in [`.env.example`](.env.example).

### 4. Create the database schema

```bash
npx prisma migrate deploy
```

This creates all tables, enables Row Level Security on every table, and creates the `avatars`
storage bucket.

### 5. Run Slotly

```bash
npm run dev
```

Open **http://localhost:3000** and sign up with any email and password. Locally, the confirmation email
goes to **Mailpit** at http://127.0.0.1:54324. Open it there and click the link.

> **Port 3000 taken?** Run `npm run dev -- -p 3100`, set both `NEXT_PUBLIC_MARKETING_URL` and
> `NEXT_PUBLIC_BOOKING_URL` to `http://localhost:3100`, and in `supabase/config.toml` change
> `site_url` and `additional_redirect_urls` to the same port, then `supabase stop && supabase start`.

### 6. Make yourself an admin (optional)

```bash
echo "UPDATE users SET role = 'SUPER_ADMIN' WHERE email = 'you@example.com';" \
  | npx prisma db execute --stdin --schema prisma/schema.prisma
```

This unlocks `/admin` for that account.

That's it. To see a working booking page:

1. **Dashboard → Availability**: check the time zone (it defaults to your browser's) and your hours,
   then click **Save availability**. A new account offers no times until availability is saved once.
2. **Dashboard → Event Types → New**: create an event type.
3. Open your booking page: **Dashboard → Event Types** lists each event type's link
   (`localhost:3000/<your-username>/<event-slug>`), and **Preview** opens it. Book a slot. Without
   Resend, confirmation emails are printed in the `npm run dev` terminal.

Your username is made from your name (or your email) when you sign up. See or change it in
**Dashboard → Settings → Profile**.

### Background jobs

Slotly has five scheduled endpoints. Each needs a `POST` with `Authorization: Bearer $CRON_SECRET`.
They reject every request until `CRON_SECRET` is set to a random value of at least 32 characters:

| Endpoint | Suggested schedule | What it does |
|---|---|---|
| `/api/workflows/webhook-retries` | every 5 minutes | Retries failed webhook deliveries |
| `/api/workflows/reminders` | every 10 minutes | Sends booking reminder emails and SMS |
| `/api/workflows/data-retention` | daily | Purges data past its retention window |
| `/api/workflows/deletion-requests` | daily | Reminds admins about open account-deletion requests until they are handled |
| `/api/workflows/billing-reminders` | hourly | Sends subscription trial reminders (only with Stripe billing set up) |

- **Vercel:** `vercel.json` schedules all five automatically. Vercel sends `CRON_SECRET` for you.
- **Docker Compose:** the `scheduler` service runs all five.
- **Anywhere else:** use cron, for example:
  ```cron
  */5 * * * * curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://your-slotly/api/workflows/webhook-retries
  */10 * * * * curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://your-slotly/api/workflows/reminders
  0 8 * * *   curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://your-slotly/api/workflows/data-retention
  0 14 * * *  curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://your-slotly/api/workflows/deletion-requests
  17 * * * *  curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://your-slotly/api/workflows/billing-reminders
  ```

### Deploying to production

**Database:** create a project at [supabase.com](https://supabase.com) (the free tier works). Use the
pooled connection string (port 6543, `?pgbouncer=true`) for `DATABASE_URL` and the direct/session
string (port 5432) for `DIRECT_URL`. Run `npx prisma migrate deploy` once against it, and again after
each upgrade. In **Authentication → URL Configuration**, set the Site URL to your
`NEXT_PUBLIC_MARKETING_URL` and add `<your URL>/**` to the redirect URLs.

**App, option A: Vercel.** Import the repo, add the variables from `.env.example`, and deploy.

**App, option B: Docker Compose.**

```bash
cp .env.example .env               # fill in your production values
docker compose run --rm migrate    # apply database migrations
docker compose up -d --build       # app on :3000, plus the job scheduler
```

The Compose file runs the Slotly app, a migration job, and the scheduler. It does **not** run Supabase
itself: point it at Supabase Cloud, or at your own
[self-hosted Supabase](https://supabase.com/docs/guides/self-hosting/docker). `NEXT_PUBLIC_*` values are
baked in at build time, so rebuild after changing them.

> **Trying Compose with a local `supabase start`?** Inside a container, `127.0.0.1` is the container
> itself. Use `host.docker.internal` in `DATABASE_URL` and `DIRECT_URL`, and set
> `NEXT_PUBLIC_SUPABASE_URL` to your machine's network address (for example
> `http://192.168.1.20:54321`; on macOS, `ipconfig getifaddr en0` prints it), because both your
> browser and the app container must reach it. With `127.0.0.1`, pages load but sign-in fails with
> "fetch failed". Put a reverse proxy with TLS (Caddy, nginx,
Traefik) in front of port 3000.

Slotly sends `Strict-Transport-Security: max-age=31536000` by default. Set `HSTS_PRELOAD=true` to send
`max-age=63072000; includeSubDomains; preload` instead. Only enable it when every subdomain is
HTTPS-only; [hstspreload.org](https://hstspreload.org/#opt-in) recommends keeping preload opt-in.

**Your own legal terms.** If you run Slotly for others, you're responsible for your own Terms of
Service and Privacy Policy. Slotly's hosted Terms, Privacy Policy and DPA are not served on self-hosted
installs. Set `LEGAL_TERMS_URL` and `LEGAL_PRIVACY_URL` to your own documents and Slotly links to them
from the footer, the sign-in page and booking pages; leave them empty and those links are hidden.

### Optional integrations

All of these are off until you add their credentials to `.env`:

| Integration | Variables | Setup helper |
|---|---|---|
| Email (Resend) | `RESEND_API_KEY`, `RESEND_FROM` | `npm run email:delivery` |
| Google Calendar / Meet | `GOOGLE_OAUTH_CLIENT_ID/SECRET` | `npm run oauth:redirects` |
| Outlook Calendar | `MICROSOFT_CLIENT_ID/SECRET` | `npm run oauth:providers` |
| Zoom | `ZOOM_CLIENT_ID/SECRET` | `npm run oauth:providers` |
| Stripe billing & paid bookings | `STRIPE_*` | `npm run stripe:billing` |
| SMS reminders (Twilio) | `TWILIO_*` | `npm run twilio:sms` |
| Durable rate limiting (Upstash) | `UPSTASH_REDIS_REST_*` | `npm run upstash:rate-limit` |

Without Resend, emails are only logged to the server console in development. In production
(`NODE_ENV=production`), sending fails until `RESEND_API_KEY` and a verified `RESEND_FROM` are set, so
booking confirmations require Resend.

### Project structure

```text
prisma/schema.prisma        Database schema
prisma/migrations/          Database migrations (apply with `prisma migrate deploy`)
src/app/                    App Router pages and API routes
src/components/             UI components (dashboard, booking flow, primitives)
src/lib/availability.ts     Slot computation and ranking
src/lib/google-calendar.ts  Google Calendar OAuth, free/busy, write-back
src/lib/team-scheduling.ts  Round-robin and collective scheduling
src/lib/webhooks.ts         Signed webhook delivery
src/middleware.ts           Session handling and rate limiting
supabase/config.toml        Local Supabase settings (`supabase start`)
```

---

## License

Copyright (C) 2026 AZR Tech-Solutions, LLC.

Slotly is open source under the **[GNU AGPL-3.0](LICENSE)** (`AGPL-3.0-only`). You can use, modify,
and self-host it freely. If you run a modified version as a network service, the AGPL requires you to
share your changes with its users.

- **[LICENSE](LICENSE):** the full AGPL-3.0 text.
- **[COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md):** want to embed, white-label, modify or host Slotly
  without the AGPL's obligations? Commercial licenses are available only by separate written agreement.
- **[TRADEMARK.md](TRADEMARK.md):** the code is open, but the **Slotly™ name and logo are not**. Forks and
  hosted derivatives must use a different name.
- **[CLA.md](CLA.md):** the agreement every contributor signs.
- The hosted service at [getslotly.io](https://getslotly.io) is governed by its own Terms of Service,
  not by this repository's licenses.

---

## Contributing

Contributions are welcome! Read [CONTRIBUTING.md](CONTRIBUTING.md) to get started.

All contributors sign a one-time **[Contributor License Agreement](CLA.md)**. A bot walks you through it
on your first pull request. The CLA lets us offer Slotly under both the AGPL and a commercial
license, which funds development.

Please also read our [Code of Conduct](CODE_OF_CONDUCT.md). To report a security issue, follow
[SECURITY.md](SECURITY.md). Please don't open a public issue for security problems.

## Community

- 💬 Discussions: https://github.com/getslotly/slotly/discussions
- 🐛 Issues: https://github.com/getslotly/slotly/issues
- ☁️ Hosted version: [getslotly.io](https://getslotly.io)
