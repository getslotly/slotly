// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse, type NextRequest } from "next/server";
import {
  attachRateLimitHeaders,
  enforceRateLimit,
} from "@/lib/rate-limit";
import { updateSession } from "@/lib/supabase/middleware";
import {
  MARKETING_URL,
  isBookingDomain,
  isPublicBookingPath,
} from "@/lib/urls";

export async function middleware(request: NextRequest) {
  const host = request.headers.get("host");
  const pathname = request.nextUrl.pathname;
  const rateLimit = await enforceRateLimit(request);
  if (rateLimit instanceof NextResponse) return rateLimit;

  if (isBookingDomain(host)) {
    if (pathname === "/" || !isPublicBookingPath(pathname)) {
      const target = new URL(MARKETING_URL);
      target.pathname = pathname;
      target.search = request.nextUrl.search;
      const response = NextResponse.redirect(target, 308);
      return rateLimit
        ? attachRateLimitHeaders(response, rateLimit)
        : response;
    }
    const response = NextResponse.next();
    return rateLimit ? attachRateLimitHeaders(response, rateLimit) : response;
  }

  const response = await updateSession(request);
  return rateLimit ? attachRateLimitHeaders(response, rateLimit) : response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|logo.svg|opengraph-image|twitter-image|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
