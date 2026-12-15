// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import {
  buildSsoRelayState,
  buildSamlRedirectUrl,
  findEnabledSsoConfig,
  normalizeSsoDomain,
  sanitizeRelayNext,
  SSO_DISABLED_MESSAGE,
  ssoFeatureEnabled,
} from "@/lib/sso";

const QuerySchema = z.object({
  domain: z.string().min(3).max(253),
  next: z.string().optional(),
});

export async function GET(req: Request) {
  if (!ssoFeatureEnabled()) {
    return NextResponse.json({ error: SSO_DISABLED_MESSAGE }, { status: 404 });
  }
  const url = new URL(req.url);
  const parsed = QuerySchema.safeParse({
    domain: url.searchParams.get("domain") ?? undefined,
    next: url.searchParams.get("next") ?? undefined,
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid SSO domain." }, { status: 400 });
  }

  const domain = normalizeSsoDomain(parsed.data.domain);
  const config = await findEnabledSsoConfig(domain);
  if (!config?.ssoDomain || !config.ssoSignOnUrl) {
    return NextResponse.json(
      { error: "SSO is not enabled for that domain." },
      { status: 404 },
    );
  }

  const relayState = buildSsoRelayState({
    domain,
    next: sanitizeRelayNext(parsed.data.next),
  });
  const redirectUrl = buildSamlRedirectUrl({
    signOnUrl: config.ssoSignOnUrl,
    relayState,
  });

  return NextResponse.redirect(redirectUrl);
}
