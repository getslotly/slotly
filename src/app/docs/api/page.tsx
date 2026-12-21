// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { Code2, FileJson, KeyRound, ShieldCheck, Terminal, Users, Webhook } from "lucide-react";
import {
  MarketingShell,
  PageHeader,
} from "@/components/landing/marketing-shell";
import { BOOKING_URL } from "@/lib/urls";

export const metadata: Metadata = {
  title: "API Reference",
  description:
    "REST endpoints exposed by Slotly: slots, bookings, event types, availability, and webhooks.",
};

const baseUrl = BOOKING_URL;

export default function ApiDocsPage() {
  return (
    <MarketingShell>
      <PageHeader
        eyebrow="Reference"
        title="API"
        subtitle="Build on Slotly with public booking endpoints, API-key access, and signed booking webhooks."
      />
      <section className="mx-auto grid max-w-6xl gap-8 px-6 pb-24 lg:grid-cols-[240px_1fr]">
        <aside className="hidden lg:block">
          <nav className="sticky top-24 space-y-1 text-sm">
            <DocAnchor href="#quick-start">Quick start</DocAnchor>
            <DocAnchor href="#auth">Authentication</DocAnchor>
            <DocAnchor href="#public">Public booking</DocAnchor>
            <DocAnchor href="#host-api">Host API</DocAnchor>
            <DocAnchor href="#scim">SCIM</DocAnchor>
            <DocAnchor href="#webhooks">Webhooks</DocAnchor>
            <DocAnchor href="/docs/zapier-make">Zapier / Make</DocAnchor>
            <DocAnchor href="#rate-limits">Rate limits</DocAnchor>
            <DocAnchor href="#errors">Errors</DocAnchor>
          </nav>
        </aside>

        <div className="space-y-10">
          <article
            id="quick-start"
            className="scroll-mt-24 rounded-2xl border border-[#DCE8FF] bg-white p-6 shadow-sm shadow-blue-950/[0.03]"
          >
            <SectionLabel icon={<Terminal className="h-4 w-4" />}>
              Quick start
            </SectionLabel>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight">
              Create a booking from an API key
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
              Generate an API key from the Developer page, fetch your event
              types, then create bookings against an <code>eventTypeId</code>.
              Responses use a consistent <code>{"{ data: ... }"}</code> shape.
            </p>
            <Link
              href="/api/docs/openapi.json"
              className="mt-4 inline-flex items-center gap-2 rounded-lg border border-[#AFC7FF] bg-[#F8FBFF] px-3 py-2 text-sm font-semibold text-[#315CF6] transition hover:border-[#315CF6] hover:bg-white"
            >
              <FileJson className="h-4 w-4" />
              OpenAPI JSON
            </Link>
            <CodeBlock
              code={`curl ${baseUrl}/api/v1/event-types \\
  -H "Authorization: Bearer sk_slotly_live_xxx"

curl ${baseUrl}/api/v1/bookings \\
  -X POST \\
  -H "Authorization: Bearer sk_slotly_live_xxx" \\
  -H "Content-Type: application/json" \\
  -d '{
    "eventTypeId": "evt_123",
    "startTime": "2026-06-18T20:30:00.000Z",
    "guestName": "Aisha Khan",
    "guestEmail": "aisha@example.com",
    "additionalGuestEmails": ["omar@example.com"],
    "guestTz": "America/Chicago",
    "notes": "Please send the prep deck.",
    "referrer": "https://example.com/resources",
    "utmSource": "newsletter",
    "utmMedium": "email",
    "utmCampaign": "summer-open-house"
  }'`}
            />
          </article>

          <article
            id="auth"
            className="scroll-mt-24 rounded-2xl border border-[#DCE8FF] bg-white p-6 shadow-sm shadow-blue-950/[0.03]"
          >
            <SectionLabel icon={<KeyRound className="h-4 w-4" />}>
              Authentication
            </SectionLabel>
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              <InfoCard
                title="API keys"
                text="Create Bearer tokens from Dashboard -> Developer. Tokens are shown once, stored hashed, and can be revoked at any time."
              />
              <InfoCard
                title="Public links"
                text="Slot and booking endpoints for public pages use username, slug, teamSlug, or eventSlug instead of API keys."
              />
            </div>
            <CodeBlock
              code={`Authorization: Bearer sk_slotly_live_xxx
Content-Type: application/json`}
            />
          </article>

          <article id="public" className="scroll-mt-24 space-y-4">
            <SectionLabel icon={<Terminal className="h-4 w-4" />}>
              Public booking endpoints
            </SectionLabel>
            <p className="max-w-3xl text-sm leading-6 text-slate-600">
              These power Slotly's public booking pages and embeds. They are
              rate-limited and only expose the details needed for scheduling.
            </p>
            <Endpoint
              method="GET"
              path="/api/slots/week?username=:u&slug=:s&weekStart=YYYY-MM-DD&ranked=1"
              note="Returns a 7-day slot grid plus ranked recommended times."
            />
            <Endpoint
              method="GET"
              path="/api/slots?username=:u&slug=:s&date=YYYY-MM-DD"
              note="Returns valid available times for one date."
            />
            <Endpoint
              method="POST"
              path="/api/bookings"
              note="Creates a booking with username, slug, startTime, guestName, guestEmail, optional additionalGuestEmails, guestTz, notes, customAnswers, optional referrer attribution, and validated file-attachment answers."
            />
            <Endpoint
              method="POST"
              path="/api/booking-attachments"
              note="Uploads a public booking attachment for FILE custom questions. Uses multipart form data with questionId and file; returns a Slotly-hosted attachment URL."
            />
            <Endpoint
              method="GET"
              path="/api/team-slots/week?teamSlug=:team&eventSlug=:event&weekStart=YYYY-MM-DD&ranked=1"
              note="Returns round-robin or collective team availability."
            />
            <Endpoint
              method="POST"
              path="/api/team-bookings"
              note="Creates a team booking, assigns the host for round-robin event types, supports optional additionalGuestEmails, and can store optional referrer attribution."
            />
          </article>

          <article id="host-api" className="scroll-mt-24 space-y-4">
            <SectionLabel icon={<Code2 className="h-4 w-4" />}>
              API-key endpoints
            </SectionLabel>
            <p className="max-w-3xl text-sm leading-6 text-slate-600">
              Use these endpoints to sync event types, bookings, and
              availability with your own systems. List endpoints return up to
              100 records ordered by newest first and include pagination
              metadata.
            </p>
            <Endpoint
              method="GET"
              path="/api/v1/me"
              note="Read the account identity attached to the API key. Useful for smoke tests and integration setup validation."
            />
            <Endpoint
              method="GET"
              path="/api/v1/event-types?active=true&limit=50"
              note="List event types with cursor pagination. Optional active: true or false. Use pagination.nextCursor as cursor for the next page."
            />
            <Endpoint
              method="POST"
              path="/api/v1/event-types"
              note="Create an event type with booking rules, location, paid-booking promo fields, active state, and customQuestions. Question types include TEXT, TEXTAREA, EMAIL, PHONE, URL, FILE, and SELECT."
            />
            <Endpoint
              method="GET"
              path="/api/v1/event-types/:id"
              note="Read one event type and its public bookingUrl and embedUrl."
            />
            <Endpoint
              method="PATCH"
              path="/api/v1/event-types/:id"
              note="Update event type fields, paid-booking promo fields, or replace its customQuestions array, including FILE upload questions."
            />
            <Endpoint
              method="DELETE"
              path="/api/v1/event-types/:id"
              note="Delete an event type owned by the API key user."
            />
            <Endpoint
              method="POST"
              path="/api/v1/event-types/:id/duplicate"
              note="Duplicate an existing event type with API-key auth, including rules, branding, questions, and event-specific workflows."
            />
            <Endpoint
              method="GET"
              path="/api/v1/bookings?status=confirmed&limit=50"
              note="List bookings with cursor pagination. Optional status: pending, confirmed, cancelled, rescheduled, or no_show. Use pagination.nextCursor as cursor for the next page."
            />
            <Endpoint
              method="POST"
              path="/api/v1/bookings"
              note="Create a booking after Slotly validates availability, buffers, notice, booking window, conflicts, and optional referrer attribution."
            />
            <Endpoint
              method="DELETE"
              path="/api/v1/bookings/:id"
              note="Cancel a future booking and dispatch cancellation webhooks."
            />
            <Endpoint
              method="POST"
              path="/api/v1/bookings/:id/approval"
              note='Approve or decline a pending booking request with {"action":"approve"} or {"action":"decline","reason":"Optional note"}. Approval creates calendar events, sends confirmation email, and dispatches booking webhooks.'
            />
            <Endpoint
              method="GET"
              path="/api/v1/people?q=acme&limit=50"
              note="List saved contacts with cursor pagination and optional search across name, email, and company."
            />
            <Endpoint
              method="POST"
              path="/api/v1/people"
              note="Create a contact with name, optional email, phone, company, and notes."
            />
            <Endpoint
              method="GET"
              path="/api/v1/people/:id"
              note="Read one contact owned by the API key user."
            />
            <Endpoint
              method="PATCH"
              path="/api/v1/people/:id"
              note="Update contact profile fields."
            />
            <Endpoint
              method="DELETE"
              path="/api/v1/people/:id"
              note="Delete a contact owned by the API key user."
            />
            <Endpoint
              method="GET"
              path="/api/v1/teams?limit=50"
              note="List teams where the API key user is an active member."
            />
            <Endpoint
              method="POST"
              path="/api/v1/teams"
              note="Create a team when the account has team access."
            />
            <Endpoint
              method="GET"
              path="/api/v1/teams/:id"
              note="Read team details, members, team event types, host assignments, and public booking links."
            />
            <Endpoint
              method="PATCH"
              path="/api/v1/teams/:id"
              note="Update team name or slug. Owner or admin role required."
            />
            <Endpoint
              method="DELETE"
              path="/api/v1/teams/:id"
              note="Delete a team. Owner role required."
            />
            <Endpoint
              method="GET"
              path="/api/v1/teams/:id/members"
              note="List active and inactive members for a team."
            />
            <Endpoint
              method="POST"
              path="/api/v1/teams/:id/members"
              note="Invite a Slotly user by username or email (202). They join only after accepting the emailed invite. Owner or admin role required."
            />
            <Endpoint
              method="PATCH"
              path="/api/v1/teams/:id/members"
              note="Update member role, active state, scheduling access, or booking weight."
            />
            <Endpoint
              method="DELETE"
              path="/api/v1/teams/:id/members?userId=:userId"
              note="Remove a non-owner team member."
            />
            <Endpoint
              method="GET"
              path="/api/v1/teams/:id/event-types?active=true&limit=50"
              note="List team scheduling links with host assignments and public bookingUrl values."
            />
            <Endpoint
              method="POST"
              path="/api/v1/teams/:id/event-types"
              note="Create round-robin or collective team event types with hosts and weights."
            />
            <Endpoint
              method="PATCH"
              path="/api/v1/teams/:id/event-types?eventTypeId=:eventTypeId"
              note="Update a team event type, routing mode, status, or host assignments."
            />
            <Endpoint
              method="DELETE"
              path="/api/v1/teams/:id/event-types?eventTypeId=:eventTypeId"
              note="Delete a team event type. Owner or admin role required."
            />
            <Endpoint
              method="GET"
              path="/api/v1/teams/:id/calendar-events?start=2026-06-01T00:00:00.000Z&end=2026-07-01T00:00:00.000Z"
              note="List master-calendar events for a team, optionally filtered by date range or userId."
            />
            <Endpoint
              method="POST"
              path="/api/v1/teams/:id/calendar-events"
              note="Create a team master-calendar event for yourself, or for another member when owner/admin."
            />
            <Endpoint
              method="GET"
              path="/api/v1/teams/:id/calendar-events/:eventId"
              note="Read one team master-calendar event."
            />
            <Endpoint
              method="PATCH"
              path="/api/v1/teams/:id/calendar-events/:eventId"
              note="Update a team master-calendar event. Members can edit their own; owners/admins can edit any."
            />
            <Endpoint
              method="DELETE"
              path="/api/v1/teams/:id/calendar-events/:eventId"
              note="Delete a team master-calendar event. Members can delete their own; owners/admins can delete any."
            />
            <Endpoint
              method="GET"
              path="/api/v1/teams/:id/analytics?from=2026-06-01&to=2026-06-30"
              note="Read team booking totals, manual calendar events, host utilization, team link performance, daily trends, and upcoming workload. Use days for quick ranges or from/to for a custom YYYY-MM-DD reporting window."
            />
            <Endpoint
              method="GET"
              path="/api/v1/teams/:id/analytics/export?from=2026-06-01&to=2026-06-30"
              note="Download a CSV team analytics report with summary totals, member utilization, team link performance, daily trends, and upcoming items. Supports days or a custom from/to date range."
            />
            <Endpoint
              method="GET"
              path="/api/teams/:id/bookings/export?type=event&calendarStatus=upcoming&from=2026-06-01&to=2026-06-30"
              note="Download a dashboard-authenticated CSV of team bookings and master-calendar events. Optional filters: q, type, calendarStatus, status, from, to, and limit. Date filters accept YYYY-MM-DD or ISO date-time values."
            />
            <Endpoint
              method="GET"
              path="/api/v1/routing-forms?active=true&limit=50"
              note="List routing forms with target event type metadata and publicUrl values."
            />
            <Endpoint
              method="POST"
              path="/api/v1/routing-forms"
              note="Create an intake routing form with questions, conditional routingRules, and a fallback target event type."
            />
            <Endpoint
              method="GET"
              path="/api/v1/routing-forms/:id"
              note="Read one routing form owned by the API key user."
            />
            <Endpoint
              method="PATCH"
              path="/api/v1/routing-forms/:id"
              note="Update routing form title, URL, questions, routingRules, target event type, or active state."
            />
            <Endpoint
              method="DELETE"
              path="/api/v1/routing-forms/:id"
              note="Delete a routing form owned by the API key user."
            />
            <Endpoint
              method="GET"
              path="/api/v1/analytics?from=2026-06-01&to=2026-06-30"
              note="Read booking totals, conversion, revenue, top event types, source attribution, daily buckets, and upcoming meetings. Use days for quick ranges or from/to for a custom YYYY-MM-DD reporting window."
            />
            <Endpoint
              method="GET"
              path="/api/v1/analytics/export?from=2026-06-01&to=2026-06-30"
              note="Download a CSV analytics report with summary totals, event performance, traffic sources, daily trends, routing performance, team utilization, and upcoming meetings. Supports days or a custom from/to date range."
            />
            <Endpoint
              method="GET"
              path="/api/v1/one-off-links?status=ACTIVE&limit=50"
              note="List private one-off booking links with usage counts, expiry, and publicUrl values."
            />
            <Endpoint
              method="POST"
              path="/api/v1/one-off-links"
              note="Create a limited-use private booking link for an active event type."
            />
            <Endpoint
              method="GET"
              path="/api/v1/one-off-links/:id"
              note="Read one one-off link owned by the API key user."
            />
            <Endpoint
              method="PATCH"
              path="/api/v1/one-off-links/:id"
              note="Update label, max uses, status, or expiry."
            />
            <Endpoint
              method="DELETE"
              path="/api/v1/one-off-links/:id"
              note="Delete a one-off link owned by the API key user."
            />
            <Endpoint
              method="GET"
              path="/api/v1/meeting-polls?status=OPEN&limit=50"
              note="List meeting polls with options, vote counts, responses, finalized booking info, and publicUrl values."
            />
            <Endpoint
              method="POST"
              path="/api/v1/meeting-polls"
              note="Create a meeting poll with 2-12 proposed start times for an active event type."
            />
            <Endpoint
              method="GET"
              path="/api/v1/meeting-polls/:id"
              note="Read one meeting poll owned by the API key user."
            />
            <Endpoint
              method="PATCH"
              path="/api/v1/meeting-polls/:id"
              note="Update title, description, open/closed status, or expiry for an unfinalized poll."
            />
            <Endpoint
              method="POST"
              path="/api/v1/meeting-polls/:id/finalize"
              note="Finalize a poll option into a confirmed booking with connected calendar and Zoom writeback."
            />
            <Endpoint
              method="DELETE"
              path="/api/v1/meeting-polls/:id"
              note="Delete an unfinalized meeting poll."
            />
            <Endpoint
              method="GET"
              path="/api/v1/availability"
              note="Read timezone, weekly blocks, active date ranges, and date overrides."
            />
            <Endpoint
              method="PUT"
              path="/api/v1/availability"
              note="Replace weekly availability and overrides using the dashboard validator."
            />

            <CodeBlock
              code={`{
  "timezone": "America/Chicago",
  "activeFrom": "2026-06-01",
  "activeUntil": "2026-08-31",
  "days": [
    {
      "dayOfWeek": 1,
      "enabled": true,
      "blocks": [
        { "startTime": 540, "endTime": 1020, "priority": "IDEAL" }
      ]
    }
  ],
  "overrides": [
    {
      "date": "2026-07-04",
      "unavailable": true,
      "priority": "IDEAL",
      "note": "Holiday"
    }
  ]
}`}
            />
          </article>

          <article id="scim" className="scroll-mt-24 space-y-4">
            <SectionLabel icon={<Users className="h-4 w-4" />}>
              SCIM provisioning
            </SectionLabel>
            <p className="max-w-3xl text-sm leading-6 text-slate-600">
              Team workspaces can generate a SCIM bearer token from Settings.
              Tokens are scoped to one team and support directory-style member
              listing, provisioning, pending invite visibility, and
              active-status lifecycle updates. Groups expose the configured
              provisioning team and its active members. SCIM list endpoints
              support <code>startIndex</code>, <code>count</code>, and simple{" "}
              <code>eq</code> filters for <code>userName</code> and{" "}
              <code>displayName</code>.
            </p>
            <Endpoint
              method="GET"
              path="/api/scim/v2/ServiceProviderConfig"
              note="Expose Slotly SCIM capabilities for IdP discovery, including patch support, bearer-token auth, and filter limits."
            />
            <Endpoint
              method="GET"
              path="/api/scim/v2/ResourceTypes"
              note="List supported SCIM resource types: User and Group."
            />
            <Endpoint
              method="GET"
              path="/api/scim/v2/Schemas"
              note="List the supported User and Group schema attributes."
            />
            <Endpoint
              method="GET"
              path="/api/scim/v2/Users"
              note='List team members as a SCIM 2.0 ListResponse. Supports filter=userName eq "member@example.com". Requires Authorization: Bearer scim_slotly_xxx.'
            />
            <Endpoint
              method="POST"
              path="/api/scim/v2/Users"
              note="Provision an existing Slotly user by email, or create a pending team invite when the email does not have an account yet."
            />
            <Endpoint
              method="GET"
              path="/api/scim/v2/Users/{userId}"
              note="Fetch one provisioned team member. The id can be the SCIM user id or externalId returned by the list endpoint."
            />
            <Endpoint
              method="PATCH"
              path="/api/scim/v2/Users/{userId}"
              note="Update supported SCIM user attributes. Slotly currently supports active true/false to reactivate or deactivate team access."
            />
            <Endpoint
              method="DELETE"
              path="/api/scim/v2/Users/{userId}"
              note="Deactivate team access for a provisioned user without deleting the Slotly account. For pending invites, this revokes the invite."
            />
            <Endpoint
              method="GET"
              path="/api/scim/v2/Groups"
              note='List the SCIM provisioning team as a Group resource. Supports filter=displayName eq "Team name".'
            />
            <Endpoint
              method="GET"
              path="/api/scim/v2/Groups/{teamId}"
              note="Fetch the configured provisioning team as a SCIM Group with active member references."
            />
            <Endpoint
              method="PATCH"
              path="/api/scim/v2/Groups/{teamId}"
              note="Add or remove existing Slotly users from the provisioning team with SCIM PatchOp member operations. Seat limits are enforced."
            />
            <Endpoint
              method="PUT"
              path="/api/scim/v2/Groups/{teamId}"
              note="Replace the active provisioning group membership with a complete members list. Members omitted from the request are deactivated from the team."
            />
            <CodeBlock
              code={`curl ${baseUrl}/api/scim/v2/ServiceProviderConfig

curl '${baseUrl}/api/scim/v2/Users?startIndex=1&count=50' \\
  -H "Authorization: Bearer scim_slotly_xxx"

curl ${baseUrl}/api/scim/v2/Users \\
  -X POST \\
  -H "Authorization: Bearer scim_slotly_xxx" \\
  -H "Content-Type: application/scim+json" \\
  -d '{ "userName": "member@example.com", "active": true }'

curl ${baseUrl}/api/scim/v2/Users/usr_123 \\
  -X PATCH \\
  -H "Authorization: Bearer scim_slotly_xxx" \\
  -H "Content-Type: application/scim+json" \\
  -d '{ "active": false }'

curl ${baseUrl}/api/scim/v2/Groups \\
  -H "Authorization: Bearer scim_slotly_xxx"

curl ${baseUrl}/api/scim/v2/Groups/team_123 \\
  -X PATCH \\
  -H "Authorization: Bearer scim_slotly_xxx" \\
  -H "Content-Type: application/scim+json" \\
  -d '{ "Operations": [{ "op": "add", "value": { "members": [{ "value": "usr_123" }] } }] }'

curl ${baseUrl}/api/scim/v2/Groups/team_123 \\
  -X PUT \\
  -H "Authorization: Bearer scim_slotly_xxx" \\
  -H "Content-Type: application/scim+json" \\
  -d '{ "displayName": "Sales", "members": [{ "value": "usr_123" }] }'`}
            />
          </article>

          <article
            id="webhooks"
            className="scroll-mt-24 rounded-2xl border border-[#DCE8FF] bg-white p-6 shadow-sm shadow-blue-950/[0.03]"
          >
            <SectionLabel icon={<Webhook className="h-4 w-4" />}>
              Webhooks
            </SectionLabel>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight">
              Signed booking lifecycle events
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
              Configure webhooks from Dashboard &rarr; Developer. Slotly sends
              <code>BOOKING_CREATED</code>, <code>BOOKING_APPROVED</code>,{" "}
              <code>BOOKING_DECLINED</code>,{" "}
              <code>BOOKING_PAYMENT_REQUESTED</code>, <code>BOOKING_PAID</code>,{" "}
              <code>BOOKING_CANCELLED</code>, <code>BOOKING_RESCHEDULED</code>,{" "}
              and <code>BOOKING_NO_SHOW</code> to active endpoints.
            </p>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <InfoCard
                title="Headers"
                text="Each delivery includes Slotly-Event and Slotly-Signature. The signature is sha256=<hex hmac> of the raw JSON body."
              />
              <InfoCard
                title="Retries"
                text="The Developer page shows recent deliveries and lets you manually retry failed or test deliveries."
              />
            </div>
            <CodeBlock
              code={`const crypto = require("crypto");

function verifySlotlyWebhook(rawBody, signatureHeader, secret) {
  const expected = crypto
    .createHmac("sha256", secret)
    .update(rawBody)
    .digest("hex");

  return signatureHeader === \`sha256=\${expected}\`;
}`}
            />
            <Link
              href="/docs/zapier-make"
              className="mt-4 inline-flex items-center rounded-lg border border-[#AFC7FF] bg-[#F8FBFF] px-3 py-2 text-sm font-semibold text-[#315CF6] transition hover:border-[#315CF6] hover:bg-white"
            >
              View Zapier and Make recipes
            </Link>
            <CodeBlock
              code={`{
  "id": "evt_booking_123_booking_created",
  "type": "BOOKING_CREATED",
  "createdAt": "2026-06-03T19:00:00.000Z",
  "data": {
    "booking": {
      "id": "booking_123",
      "guestName": "Aisha Khan",
      "guestEmail": "aisha@example.com",
      "additionalGuestEmails": ["omar@example.com"],
      "guestTz": "America/Chicago",
      "startTime": "2026-06-18T20:30:00.000Z",
      "endTime": "2026-06-18T21:00:00.000Z",
      "status": "CONFIRMED"
    },
    "eventType": {
      "id": "evt_123",
      "title": "30 Minute Meeting",
      "slug": "intro",
      "duration": 30
    }
  }
}`}
            />
          </article>

          <article
            id="rate-limits"
            className="scroll-mt-24 rounded-2xl border border-[#DCE8FF] bg-white p-6 shadow-sm shadow-blue-950/[0.03]"
          >
            <SectionLabel icon={<ShieldCheck className="h-4 w-4" />}>
              Rate limits
            </SectionLabel>
            <div className="mt-3 space-y-3 text-sm leading-6 text-slate-600">
              <p>
                API-key requests under <code>/api/v1</code> allow 120 requests per minute per key by
                default. Set <code>API_RATE_LIMIT_PER_MINUTE</code> to change it. Requests over the
                limit return <code>429</code> with a <code>Retry-After: 60</code> header.
              </p>
              <p>
                Public booking routes and <code>/api/v1</code> also use per-IP middleware limits:
                20 booking writes and 180 slot reads per 10 minutes, and 300{" "}
                <code>/api/v1</code> requests per 10 minutes. When{" "}
                <code>UPSTASH_REDIS_REST_URL</code> and <code>UPSTASH_REDIS_REST_TOKEN</code> are
                set, counters live in Upstash Redis and are shared across instances. Without them,
                counters are kept in memory per instance. Responses carry{" "}
                <code>X-RateLimit-Limit</code>, <code>X-RateLimit-Remaining</code> and{" "}
                <code>X-RateLimit-Reset</code> (Unix seconds).
              </p>
            </div>
            <CodeBlock
              code={`HTTP/1.1 429 Too Many Requests
Content-Type: application/json

{"error":"Too many requests. Please wait a moment and try again."}`}
            />
          </article>

          <article id="errors" className="scroll-mt-24 space-y-4">
            <SectionLabel icon={<ShieldCheck className="h-4 w-4" />}>
              Errors and limits
            </SectionLabel>
            <div className="grid gap-3 md:grid-cols-2">
              <InfoCard
                title="400 Bad Request"
                text="Returned when JSON is invalid, validation fails, or a time range is not allowed."
              />
              <InfoCard
                title="401 Unauthorized"
                text="Returned when the Bearer token is missing, invalid, or revoked."
              />
              <InfoCard
                title="404 Not Found"
                text="Returned when a resource is missing or belongs to another user."
              />
              <InfoCard
                title="409 Conflict"
                text="Returned when a booking slot is no longer available or a slug already exists."
              />
            </div>
            <p className="text-sm leading-6 text-slate-600">
              Public booking endpoints are rate-limited per IP. API keys should
              be kept server-side and rotated from the Developer page if they
              are exposed.
            </p>
            <Link
              href="/dashboard/developer"
              className="inline-flex items-center rounded-lg bg-[#315CF6] px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-blue-900/15 transition hover:bg-[#264BD8]"
            >
              Open Developer page
            </Link>
          </article>
        </div>
      </section>
    </MarketingShell>
  );
}

function DocAnchor({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="block rounded-md px-3 py-2 text-slate-600 transition hover:bg-[#EEF4FF] hover:text-[#315CF6]"
    >
      {children}
    </Link>
  );
}

function SectionLabel({
  icon,
  children,
}: {
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-2 text-sm font-medium uppercase tracking-wider text-[#315CF6]">
      {icon}
      {children}
    </div>
  );
}

function InfoCard({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-xl border border-[#DCE8FF] bg-[#F8FBFF] p-4">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 text-sm leading-6 text-slate-600">{text}</p>
    </div>
  );
}

function CodeBlock({ code }: { code: string }) {
  return (
    <pre className="mt-5 overflow-x-auto rounded-xl border border-slate-200 bg-slate-950 p-4 text-xs leading-6 text-slate-100">
      <code>{code}</code>
    </pre>
  );
}

function Endpoint({
  method,
  path,
  note,
}: {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  note: string;
}) {
  const color =
    method === "GET"
      ? "bg-[#315CF6]/10 text-[#315CF6] border-[#315CF6]/20"
      : method === "POST"
        ? "bg-[#5B8CFF]/10 text-[#2563EB] border-[#5B8CFF]/25"
        : "bg-[#EA580C]/10 text-[#EA580C] border-[#EA580C]/20";
  return (
    <div className="rounded-xl border border-[#DCE8FF] bg-white p-4 shadow-sm shadow-blue-950/[0.02]">
      <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
        <span
          className={`inline-flex items-center rounded-md border px-2 py-0.5 font-semibold ${color}`}
        >
          {method}
        </span>
        <code className="text-slate-700">{path}</code>
      </div>
      <p className="mt-2 text-sm leading-6 text-slate-600">{note}</p>
    </div>
  );
}
