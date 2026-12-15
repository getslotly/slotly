// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

export type ChangelogEntry = {
  date: string;
  version: string;
  title: string;
  items: string[];
};

export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    date: "June 4, 2026",
    version: "v0.10",
    title: "Enterprise scheduling and advanced intake",
    items: [
      "Settings now includes custom booking-domain setup, DNS verification, SAML SSO metadata, and SCIM provisioning token controls.",
      "Routing forms now support conditional routing rules that send guests to different event types based on intake answers.",
      "Custom booking questions now include file uploads for PDFs, documents, text files, and common image formats.",
      "Event types can now require manual approval before requests become confirmed calendar bookings.",
      "Meeting polls, one-off links, team master-calendar events, and advanced event types are covered by the public API surface.",
    ],
  },
  {
    date: "June 4, 2026",
    version: "v0.9",
    title: "Developer API, privacy controls, and onboarding",
    items: [
      "API-key endpoints now cover people, teams, team members, and team event types.",
      "Booking data retention controls and audit log CSV exports are available in Settings.",
      "Webhook deliveries retry automatically and API usage is tracked with rate limiting.",
      "The dashboard now includes an onboarding checklist based on real account progress.",
    ],
  },
  {
    date: "June 3, 2026",
    version: "v0.8",
    title: "Calendar integrations, analytics, and teams",
    items: [
      "Outlook Calendar OAuth foundation with Microsoft Graph free/busy checks, event creation, cancellation cleanup, and Settings connection UI.",
      "Google Calendar write-back, Google Meet creation, and busy-time checks are wired into booking validation.",
      "Team seat limits are enforced server-side and visible in the Teams UI.",
      "Analytics now includes source/referrer breakdowns and attributed booking conversion.",
      "Calendar subscription feeds let users subscribe from Apple Calendar, iOS Calendar, Outlook, or Google Calendar.",
    ],
  },
  {
    date: "May 15, 2026",
    version: "v0.4",
    title: "Pricing, login polish, dual-domain deploy",
    items: [
      "Pricing tiers (Free / Standard / Team) on the landing and a standalone /pricing page.",
      "Login redesigned with Sign in / Sign up tabs, email+password, and Google OAuth.",
      "Production deployed: getslotly.io for the app, slotly.to for short booking links.",
      "Smart Overlay route renamed [eventSlug] for clarity; Pricing/Docs/Status nav pages filled in.",
    ],
  },
  {
    date: "May 15, 2026",
    version: "v0.3",
    title: "Brand mark, OG card, repo on GitHub",
    items: [
      "SVG SlotlyMark + Slotly wordmark wired through header, footer, login, sidebar, booking page.",
      "next/og dynamic OG card with animated gradient mesh + gradient headline.",
      "Vercel auto-deploy on push.",
    ],
  },
  {
    date: "May 15, 2026",
    version: "v0.2",
    title: "Smart Overlay + Ranked Availability",
    items: [
      "New visual week grid with side-by-side day columns and absolutely-positioned slot tiles.",
      "Guests can connect Google or Outlook Calendar, or import an .ics calendar overlay, to see mutual openings.",
      "Hosts can mark each day Ideal or Backup; top picks lead with Ideal windows.",
      "Slot engine rewritten as a pure function; 7 unit tests including 2 DST cases pass.",
    ],
  },
  {
    date: "May 14, 2026",
    version: "v0.1",
    title: "Initial scaffold",
    items: [
      "Next.js 15 + Tailwind + shadcn-style UI + Prisma + Supabase.",
      "Event types, availability editor, public booking page, mocked email confirmation.",
      "Atomic booking inserts with Serializable transaction to prevent double-book.",
    ],
  },
];
