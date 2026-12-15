// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { randomUUID } from "crypto";
import { deflateRawSync } from "zlib";
import { prisma } from "@/lib/prisma";
import { MARKETING_URL } from "@/lib/urls";
import { safeRelativePath } from "@/lib/safe-redirect";

export const SAML_SP_ENTITY_ID = `${MARKETING_URL}/saml/metadata`;
export const SAML_ACS_URL = `${MARKETING_URL}/api/auth/saml/callback`;

/**
 * SAML SSO is switched off unless SSO_ENABLED=true. It stays off until Enterprise SSO with DNS (TXT record)
 * domain verification exists: without proof of domain ownership, an SSO setup could vouch for addresses at a
 * domain its owner doesn't control. No exceptions, including for super admins.
 */
export function ssoFeatureEnabled(): boolean {
  return process.env.SSO_ENABLED === "true";
}

export const SSO_DISABLED_MESSAGE = "Contact us for Enterprise SSO.";

/** Domains anyone can get an address at. Never accepted as an SSO domain. */
const PUBLIC_EMAIL_DOMAINS = new Set([
  "gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "live.com", "msn.com", "yahoo.com",
  "ymail.com", "rocketmail.com", "aol.com", "icloud.com", "me.com", "mac.com", "proton.me", "protonmail.com",
  "pm.me", "gmx.com", "gmx.net", "gmx.de", "mail.com", "zoho.com", "zohomail.com", "yandex.com", "yandex.ru",
  "mail.ru", "fastmail.com", "hey.com", "tutanota.com", "tuta.io", "qq.com", "163.com", "126.com",
  "hotmail.co.uk", "yahoo.co.uk", "outlook.co.uk", "web.de", "comcast.net", "att.net", "verizon.net",
]);

export function isPublicEmailDomain(domain: string): boolean {
  const normalized = normalizeSsoDomain(domain);
  return PUBLIC_EMAIL_DOMAINS.has(normalized) || normalized.startsWith("yahoo.") || normalized.startsWith("hotmail.");
}

/**
 * Whether an SSO domain has been proven to belong to the account that configured it. Always false until DNS
 * verification is built; until then SSO may only sign in to accounts it created itself.
 */
export function isSsoDomainVerified(_config: { ssoDomain: string | null }): boolean {
  return false;
}

export type ExistingAuthAccount = { id: string; ssoDomain: string | null } | null;

/** The sign-in account (Supabase auth user) for an email, with the SSO domain that created it, if any. */
export async function findAuthAccountByEmail(email: string): Promise<ExistingAuthAccount> {
  const rows = await prisma.$queryRaw<{ id: string; sso_domain: string | null }[]>`
    select id::text as id, raw_app_meta_data->>'sso_domain' as sso_domain
    from auth.users
    where lower(email) = lower(${email})
    limit 1`;
  const row = rows[0];
  return row ? { id: row.id, ssoDomain: row.sso_domain } : null;
}

/**
 * What a SAML sign-in may do. SSO may create a new account, or sign in to one it created itself (marked in
 * app_metadata.sso_domain, which users can't edit). It never signs in to an account that existed before,
 * unless the SSO domain has been verified as belonging to the configuring organization.
 */
export function ssoSignInDecision(
  existing: ExistingAuthAccount,
  config: { ssoDomain: string | null },
): "create" | "sign-in" | "refuse" {
  if (!existing) return "create";
  if (config.ssoDomain && existing.ssoDomain === normalizeSsoDomain(config.ssoDomain)) return "sign-in";
  return isSsoDomainVerified(config) ? "sign-in" : "refuse";
}

export function normalizeSsoDomain(value: string) {
  return value.trim().toLowerCase().replace(/^@/, "");
}

export function domainFromEmail(email: string) {
  const domain = email.split("@")[1];
  return domain ? normalizeSsoDomain(domain) : null;
}

export async function findEnabledSsoConfig(domain: string) {
  if (!ssoFeatureEnabled()) return null;
  return prisma.user.findFirst({
    where: {
      ssoDomain: { equals: normalizeSsoDomain(domain), mode: "insensitive" },
      ssoEnabled: true,
    },
    select: {
      id: true,
      ssoDomain: true,
      ssoProviderName: true,
      ssoEntityId: true,
      ssoSignOnUrl: true,
      ssoCertificate: true,
      ssoEnabled: true,
      ssoEnforced: true,
    },
  });
}

export function buildSamlRedirectUrl({
  signOnUrl,
  relayState,
}: {
  signOnUrl: string;
  relayState: string;
}) {
  const requestXml = buildAuthnRequestXml(signOnUrl);
  const samlRequest = deflateRawSync(Buffer.from(requestXml)).toString("base64");
  const url = new URL(signOnUrl);
  url.searchParams.set("SAMLRequest", samlRequest);
  url.searchParams.set("RelayState", relayState);
  return url.toString();
}

export function buildSsoRelayState({
  domain,
  next,
}: {
  domain: string;
  next: string;
}) {
  return Buffer.from(
    JSON.stringify({
      domain: normalizeSsoDomain(domain),
      next: sanitizeRelayNext(next),
    }),
  ).toString("base64url");
}

export function parseSsoRelayState(value: string | null) {
  if (!value) return null;

  try {
    const decoded = JSON.parse(
      Buffer.from(value, "base64url").toString("utf8"),
    ) as { domain?: unknown; next?: unknown };
    if (typeof decoded.domain !== "string") return null;

    return {
      domain: normalizeSsoDomain(decoded.domain),
      next:
        typeof decoded.next === "string"
          ? sanitizeRelayNext(decoded.next)
          : "/dashboard",
    };
  } catch {
    return null;
  }
}

export function sanitizeRelayNext(value?: string | null) {
  return safeRelativePath(value);
}

export function buildServiceProviderMetadataXml() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<EntityDescriptor xmlns="urn:oasis:names:tc:SAML:2.0:metadata" entityID="${escapeXml(SAML_SP_ENTITY_ID)}">
  <SPSSODescriptor AuthnRequestsSigned="false" WantAssertionsSigned="true" protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol">
    <NameIDFormat>urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress</NameIDFormat>
    <AssertionConsumerService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST" Location="${escapeXml(SAML_ACS_URL)}" index="0" isDefault="true" />
  </SPSSODescriptor>
</EntityDescriptor>`;
}

function buildAuthnRequestXml(destination: string) {
  const issueInstant = new Date().toISOString();
  return `<samlp:AuthnRequest xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" ID="_${randomUUID()}" Version="2.0" IssueInstant="${issueInstant}" ProtocolBinding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST" AssertionConsumerServiceURL="${escapeXml(SAML_ACS_URL)}" Destination="${escapeXml(destination)}">
  <saml:Issuer xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion">${escapeXml(SAML_SP_ENTITY_ID)}</saml:Issuer>
  <samlp:NameIDPolicy Format="urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress" AllowCreate="true" />
</samlp:AuthnRequest>`;
}

function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}
