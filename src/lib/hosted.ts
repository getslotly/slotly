// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { notFound } from "next/navigation";
import { MARKETING_URL } from "@/lib/urls";

/**
 * True only on the official hosted deployment (getslotly.io).
 * Self-hosted installs leave NEXT_PUBLIC_HOSTED unset, which hides the
 * marketing site and the hosted service's legal pages (Terms, Privacy, DPA…),
 * since those documents describe the hosted business, not your install.
 */
export const IS_HOSTED = process.env.NEXT_PUBLIC_HOSTED === "true";

/** Path prefixes that only exist on the hosted deployment. */
export const HOSTED_ONLY_PATHS = [
  "/about",
  "/pricing",
  "/customers",
  "/press",
  "/changelog",
  "/contact",
  "/status",
  "/security",
  "/terms",
  "/privacy",
  "/legal",
] as const;

export function isHostedOnlyHref(href: string): boolean {
  const path = href.split(/[?#]/)[0];
  if (path === "/" && href.includes("#")) return true; // landing-page anchors
  return HOSTED_ONLY_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
}

/** Call at the top of a hosted-only page: renders 404 on self-hosted installs. */
export function hostedOnly(): void {
  if (!IS_HOSTED) notFound();
}

export type LegalDoc = "terms" | "privacy";

/**
 * Where a Terms or Privacy link should point, or null to leave the link out.
 * Hosted: Slotly's own pages. Self-hosted: the operator's own documents from
 * LEGAL_TERMS_URL / LEGAL_PRIVACY_URL (http(s) only), else no link at all, since
 * Slotly's documents describe the hosted service, not someone else's install.
 */
export function resolveLegalHref(
  doc: LegalDoc,
  options: { hosted: boolean; termsUrl?: string; privacyUrl?: string },
): string | null {
  if (options.hosted) return `/${doc}`;
  const raw = (doc === "terms" ? options.termsUrl : options.privacyUrl)?.trim() ?? "";
  return /^https?:\/\/\S+$/i.test(raw) ? raw : null;
}

/** Terms/Privacy link for this deployment (relative on hosted), or null. */
export function legalHref(doc: LegalDoc): string | null {
  // Written out in full so Next.js can inline them for the browser (see next.config.ts).
  return resolveLegalHref(doc, {
    hosted: IS_HOSTED,
    termsUrl: process.env.LEGAL_TERMS_URL,
    privacyUrl: process.env.LEGAL_PRIVACY_URL,
  });
}

/** Same as legalHref, but absolute, for emails and pages on the booking domain. */
export function absoluteLegalHref(doc: LegalDoc): string | null {
  const href = legalHref(doc);
  return href && href.startsWith("/") ? `${MARKETING_URL}${href}` : href;
}
