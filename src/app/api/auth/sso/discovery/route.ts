// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import {
  domainFromEmail,
  findEnabledSsoConfig,
  normalizeSsoDomain,
  ssoFeatureEnabled,
} from "@/lib/sso";
import { safeRelativePath } from "@/lib/safe-redirect";

const QuerySchema = z.object({
  email: z.string().email().optional(),
  domain: z.string().min(3).max(253).optional(),
  next: z.string().optional(),
});

export async function GET(req: Request) {
  if (!ssoFeatureEnabled()) return NextResponse.json({ sso: null });
  const url = new URL(req.url);
  const parsed = QuerySchema.safeParse({
    email: url.searchParams.get("email") ?? undefined,
    domain: url.searchParams.get("domain") ?? undefined,
    next: url.searchParams.get("next") ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid work email." }, { status: 400 });
  }

  const domain = parsed.data.domain
    ? normalizeSsoDomain(parsed.data.domain)
    : parsed.data.email
      ? domainFromEmail(parsed.data.email)
      : null;
  if (!domain) {
    return NextResponse.json({ sso: null });
  }

  const config = await findEnabledSsoConfig(domain);
  if (!config?.ssoDomain || !config.ssoSignOnUrl) {
    return NextResponse.json({ sso: null });
  }

  const startUrl = new URL("/api/auth/sso/start", url.origin);
  startUrl.searchParams.set("domain", config.ssoDomain);
  if (parsed.data.next) startUrl.searchParams.set("next", safeRelativePath(parsed.data.next));

  return NextResponse.json({
    sso: {
      domain: config.ssoDomain,
      providerName: config.ssoProviderName ?? "your identity provider",
      enforced: config.ssoEnforced,
      startUrl: startUrl.pathname + startUrl.search,
    },
  });
}
