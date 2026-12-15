// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { loadLocalEnv } from "./lib/load-local-env.mjs";

const useLocalEnv = process.argv.includes("--local");
if (useLocalEnv) loadLocalEnv();

const explicitBaseUrl = readArgValue("--base-url");
const marketingUrl = normalizeBaseUrl(
  explicitBaseUrl ||
    (useLocalEnv ? process.env.NEXT_PUBLIC_MARKETING_URL : null) ||
    process.env.NEXT_PUBLIC_MARKETING_URL || "http://localhost:3000",
);
const outputJson = process.argv.includes("--json");

const providers = [
  {
    name: "Google",
    console: "Google Cloud Console > APIs & Services > Credentials",
    env: ["GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET"],
    scopes: [
      "openid",
      "https://www.googleapis.com/auth/userinfo.email",
      "https://www.googleapis.com/auth/userinfo.profile",
      "https://www.googleapis.com/auth/calendar.readonly",
      "https://www.googleapis.com/auth/calendar.events",
    ],
    notes: [
      "Supabase Google login uses the /auth/callback URL.",
      "Host calendar connection needs offline access/refresh tokens.",
      "Guest calendar overlay only needs read-only calendar access.",
    ],
    redirects: [
      {
        label: "Supabase Google login callback",
        url: `${marketingUrl}/auth/callback`,
      },
      {
        label: "Host Google Calendar callback",
        url: `${marketingUrl}/api/integrations/google/callback`,
      },
      {
        label: "Guest Google Calendar overlay callback",
        url: `${marketingUrl}/api/guest-calendar/google/callback`,
      },
    ],
  },
  {
    name: "Microsoft",
    console: "Azure Portal > App registrations > Authentication",
    env: ["MICROSOFT_CLIENT_ID", "MICROSOFT_CLIENT_SECRET"],
    scopes: [
      "offline_access",
      "openid",
      "profile",
      "email",
      "User.Read",
      "Calendars.Read",
      "Calendars.ReadWrite",
    ],
    notes: [
      "Use the common Microsoft identity endpoint unless you want to restrict tenants later.",
      "Host Outlook write-back needs Calendars.ReadWrite.",
      "Guest Outlook overlay only needs Calendars.Read.",
    ],
    redirects: [
      {
        label: "Host Outlook Calendar callback",
        url: `${marketingUrl}/api/integrations/outlook/callback`,
      },
      {
        label: "Guest Outlook Calendar overlay callback",
        url: `${marketingUrl}/api/guest-calendar/outlook/callback`,
      },
    ],
  },
  {
    name: "Zoom",
    console: "Zoom App Marketplace > OAuth app > Redirect URL",
    env: ["ZOOM_CLIENT_ID", "ZOOM_CLIENT_SECRET"],
    scopes: ["user:read:user", "meeting:write:meeting"],
    notes: [
      "Zoom currently supports host connection and Zoom meeting creation.",
      "Use a user-managed OAuth app, not server-to-server OAuth, for this flow.",
    ],
    redirects: [
      {
        label: "Host Zoom callback",
        url: `${marketingUrl}/api/integrations/zoom/callback`,
      },
    ],
  },
];

if (outputJson) {
  console.log(JSON.stringify({ marketingUrl, providers }, null, 2));
} else {
  console.log("Slotly OAuth redirect checklist");
  console.log("");
  console.log(`Base URL: ${marketingUrl}`);
  console.log("");

  for (const provider of providers) {
    console.log(provider.name);
    console.log(`Console: ${provider.console}`);
    console.log(`Vercel env: ${provider.env.join(", ")}`);
    console.log(`Scopes: ${provider.scopes.join(", ")}`);
    for (const redirect of provider.redirects) {
      console.log(`- ${redirect.label}: ${redirect.url}`);
    }
    for (const note of provider.notes) {
      console.log(`Note: ${note}`);
    }
    console.log("");
  }

  console.log("Tips:");
  console.log("- Production is the default. Use --local to generate localhost callbacks.");
  console.log("- Use --base-url=https://example.com to check another deployment.");
  console.log("");
  console.log("After provider consoles are saved:");
  console.log("1. Add missing secrets with vercel env add <NAME> production.");
  console.log("2. Push a normal Git commit so Vercel rebuilds with the values.");
  console.log("3. Open /admin/setup (signed in as a super admin) and try each sign-in or connect flow once.");
}

function readArgValue(name) {
  const prefix = `${name}=`;
  const inline = process.argv.find((arg) => arg.startsWith(prefix));
  if (inline) return inline.slice(prefix.length);

  const index = process.argv.indexOf(name);
  return index === -1 ? null : process.argv[index + 1] ?? null;
}

function normalizeBaseUrl(value) {
  return value.replace(/\/+$/, "");
}
