// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { Metadata } from "next";
import {
  MarketingShell,
  PageHeader,
  Prose,
} from "@/components/landing/marketing-shell";
import { hostedOnly } from "@/lib/hosted";

export const metadata: Metadata = {
  title: "Cookie Policy",
  description:
    "The cookies Slotly uses to keep you signed in and connect calendars safely. No third-party trackers.",
};

export default function CookiesPage() {
  hostedOnly();
  const cookies = [
    {
      name: "sb-<project>-auth-token (and .0, .1 parts)",
      purpose:
        "Supabase sign-in session for account holders. Only set after you sign in; large tokens are split into parts.",
      duration: "Until you sign out (up to 400 days); the session inside renews hourly",
      type: "Essential",
    },
    {
      name: "google_oauth_state, outlook_oauth_state, zoom_oauth_state",
      purpose:
        "Security check while an account holder connects Google, Outlook or Zoom. Deleted when the connection finishes.",
      duration: "10 minutes",
      type: "Essential",
    },
    {
      name: "guest_google_oauth_state, guest_outlook_oauth_state",
      purpose:
        "Security check while a guest connects their own calendar on a booking page. Deleted when the connection finishes.",
      duration: "10 minutes",
      type: "Essential",
    },
    {
      name: "slotly_guest_calendar",
      purpose:
        "Encrypted, read-only calendar access for a guest who chooses to show their own busy times on a booking page. Not stored on our servers.",
      duration: "Up to 30 minutes",
      type: "Functional",
    },
    {
      name: "slotly_signup_tz",
      purpose:
        "Your browser's time zone, set on the sign-in page so a new account starts in your time zone instead of UTC. Read once when the account is created.",
      duration: "1 day",
      type: "Functional",
    },
  ];

  return (
    <MarketingShell>
      <PageHeader
        eyebrow="Legal"
        title="Cookie Policy"
        subtitle="Slotly uses only the cookies it needs to sign you in, connect calendars safely, and show a guest's own calendar when they ask. No third-party trackers."
      />
      <Prose>
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left">
              <tr className="text-xs font-medium uppercase tracking-wider text-slate-500">
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Purpose</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3">Type</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {cookies.map((c) => (
                <tr key={c.name}>
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">
                    {c.name}
                  </td>
                  <td className="px-4 py-3 text-slate-700">{c.purpose}</td>
                  <td className="px-4 py-3 text-slate-600">{c.duration}</td>
                  <td className="px-4 py-3 text-slate-600">{c.type}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h2 className="text-xl font-semibold text-slate-900">What we don't do</h2>
        <ul className="list-disc space-y-2 pl-6">
          <li>No third-party advertising or retargeting cookies.</li>
          <li>No Google Analytics, Facebook Pixel, or similar.</li>
          <li>
            Booking pages set no cookies unless the guest chooses to connect
            their own calendar to compare availability.
          </li>
        </ul>

        <p>
          The dashboard also keeps a few preferences in your browser&apos;s local
          storage (for example, whether you have seen the product tour). They
          never leave your device.
        </p>

        <p>
          To clear Slotly's cookies, sign out from your dashboard or clear
          cookies for <code>getslotly.io</code> (the app) and{" "}
          <code>slotly.to</code> (booking links) in your browser settings.
        </p>
      </Prose>
    </MarketingShell>
  );
}
