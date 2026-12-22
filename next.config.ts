// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import type { NextConfig } from "next";

// The Supabase origin the browser talks to (auth, storage). Allowed explicitly so
// self-hosted / local Supabase on http:// or a custom domain works with the CSP.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL)
  : null;
const supabaseOrigin = supabaseUrl?.origin ?? "";
// Preload is opt-in: hstspreload.org recommends against sending it by default.
const hstsValue =
  process.env.HSTS_PRELOAD === "true"
    ? "max-age=63072000; includeSubDomains; preload"
    : "max-age=31536000";

const nextConfig: NextConfig = {
  // Docker builds set NEXT_OUTPUT=standalone (see Dockerfile). Vercel leaves it unset.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  // Self-hosted legal links (see .env.example). Read at build time, like NEXT_PUBLIC_*,
  // so the sign-up page and booking pages can show them.
  env: {
    LEGAL_TERMS_URL: process.env.LEGAL_TERMS_URL ?? "",
    LEGAL_PRIVACY_URL: process.env.LEGAL_PRIVACY_URL ?? "",
  },
  experimental: {
    serverActions: { bodySizeLimit: "2mb" },
  },
  async headers() {
    const commonHeaders = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-DNS-Prefetch-Control", value: "on" },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=()",
      },
      {
        key: "Strict-Transport-Security",
        value: hstsValue,
      },
    ];

    return [
      {
        source: "/embed/:path*",
        headers: [
          ...commonHeaders,
          {
            key: "Content-Security-Policy",
            value:
              `default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https: ${supabaseOrigin}; connect-src 'self' https: ${supabaseOrigin}; frame-ancestors *; base-uri 'self'; form-action 'self'`,
          },
        ],
      },
      {
        // Everything except embeds: these headers would forbid framing the embed pages.
        source: "/((?!embed/).*)",
        headers: [
          ...commonHeaders,
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Content-Security-Policy",
            value:
              `default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https: ${supabaseOrigin}; connect-src 'self' https: ${supabaseOrigin}; frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://checkout.stripe.com`,
          },
        ],
      },
    ];
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "avatars.githubusercontent.com" },
      { protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/**" },
      ...(supabaseUrl && !supabaseUrl.hostname.endsWith(".supabase.co")
        ? [
            {
              protocol: supabaseUrl.protocol.replace(":", "") as "http" | "https",
              hostname: supabaseUrl.hostname,
              port: supabaseUrl.port,
              pathname: "/storage/v1/object/public/**",
            },
          ]
        : []),
    ],
  },
};

export default nextConfig;
