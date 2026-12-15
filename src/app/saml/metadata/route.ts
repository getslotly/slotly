// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { buildServiceProviderMetadataXml, SSO_DISABLED_MESSAGE, ssoFeatureEnabled } from "@/lib/sso";

export async function GET() {
  if (!ssoFeatureEnabled()) return new Response(SSO_DISABLED_MESSAGE, { status: 404 });
  return new Response(buildServiceProviderMetadataXml(), {
    headers: {
      "Content-Type": "application/samlmetadata+xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
