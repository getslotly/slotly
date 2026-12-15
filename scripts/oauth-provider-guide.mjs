// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { loadLocalEnv } from "./lib/load-local-env.mjs";

const useLocalEnv = process.argv.includes("--local");
loadLocalEnv();

const explicitBaseUrl = readArgValue("--base-url");
const marketingUrl = normalizeBaseUrl(
  explicitBaseUrl ||
    (useLocalEnv ? "http://localhost:3000" : null) ||
    process.env.NEXT_PUBLIC_MARKETING_URL || "http://localhost:3000",
);
const outputJson = process.argv.includes("--json");

const providers = [
  {
    name: "Microsoft Outlook",
    console: "Azure Portal > App registrations",
    create: [
      "Create or open the Slotly app registration.",
      "Add a Web platform under Authentication.",
      "Paste both redirect URIs.",
      "Create a client secret under Certificates & secrets.",
      "Copy Application (client) ID and the client secret value.",
    ],
    env: ["MICROSOFT_CLIENT_ID", "MICROSOFT_CLIENT_SECRET"],
    envValidation: {
      MICROSOFT_CLIENT_ID: (value) =>
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value),
      MICROSOFT_CLIENT_SECRET: (value) => value.length >= 20,
    },
    scopes: [
      "offline_access",
      "openid",
      "profile",
      "email",
      "User.Read",
      "Calendars.Read",
      "Calendars.ReadWrite",
    ],
    redirects: [
      `${marketingUrl}/api/integrations/outlook/callback`,
      `${marketingUrl}/api/guest-calendar/outlook/callback`,
    ],
    verify:
      "Settings > Outlook connects for a host, and guest Outlook overlay connects from a public booking page.",
  },
  {
    name: "Zoom",
    console: "Zoom App Marketplace > Develop > Build App > General App/OAuth",
    create: [
      "Create a user-managed OAuth app for Slotly.",
      "Add the production redirect URL.",
      "Add the listed scopes.",
      "Copy the Client ID and Client Secret.",
      "Keep the app in testing/private mode until you are ready for Zoom review.",
    ],
    env: ["ZOOM_CLIENT_ID", "ZOOM_CLIENT_SECRET"],
    envValidation: {
      ZOOM_CLIENT_ID: (value) => value.length >= 12,
      ZOOM_CLIENT_SECRET: (value) => value.length >= 20,
    },
    scopes: ["user:read:user", "meeting:write:meeting"],
    redirects: [`${marketingUrl}/api/integrations/zoom/callback`],
    verify:
      "Settings > Zoom connects, then a Zoom location event creates a Zoom meeting link.",
  },
];

if (outputJson) {
  console.log(JSON.stringify({ marketingUrl, providers: providersForJson() }, null, 2));
} else {
  console.log("Slotly OAuth provider credential setup");
  console.log("");
  console.log(`Base URL: ${marketingUrl}`);
  console.log("");

  for (const provider of providers) {
    console.log(provider.name);
    console.log(`Console: ${provider.console}`);
    console.log("");
    console.log("Current env status");
    for (const key of provider.env) {
      console.log(`${envStatus(provider, key)} ${key}`);
    }
    console.log("");
    console.log("Setup steps");
    for (const [index, step] of provider.create.entries()) {
      console.log(`${index + 1}. ${step}`);
    }
    console.log("");
    console.log("Redirect URLs");
    for (const redirect of provider.redirects) {
      console.log(`- ${redirect}`);
    }
    console.log("");
    console.log("Scopes");
    for (const scope of provider.scopes) {
      console.log(`- ${scope}`);
    }
    console.log("");
    console.log("Vercel commands");
    for (const key of provider.env) {
      if (!process.env[key]?.trim()) console.log(`vercel env add ${key} production`);
    }
    console.log("");
    console.log(`Verify: ${provider.verify}`);
    console.log("");
  }

  console.log("After adding provider values:");
  console.log("1. vercel env pull .env.local --environment=production --yes");
  console.log("2. npm run oauth:providers");
  console.log("3. Redeploy so production rebuilds with the new env values.");
  console.log("4. Open /admin/setup on your deployment (signed in as a super admin) and check the redirect URLs.");
  console.log("");
  console.log("Tips:");
  console.log("- Production is the default. Use --local to print callbacks for the local app URL.");
  console.log("- Use --base-url=https://example.com to check a preview deployment.");
  console.log("- Use --json when you want a machine-readable credential packet.");
}

function envStatus(provider, key) {
  const value = process.env[key]?.trim();
  if (!value) return "MISS";
  const validate = provider.envValidation?.[key];
  return validate && !validate(value) ? "WARN" : "PASS";
}

function providersForJson() {
  return providers.map((provider) => ({
    name: provider.name,
    console: provider.console,
    env: provider.env.map((key) => ({
      key,
      status: envStatus(provider, key),
    })),
    scopes: provider.scopes,
    redirects: provider.redirects,
    verify: provider.verify,
  }));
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
