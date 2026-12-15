// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { SAML, ValidateInResponseTo, type Profile } from "@node-saml/node-saml";
import { logAuditEvent } from "@/lib/audit-log";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  SAML_ACS_URL,
  SAML_SP_ENTITY_ID,
  domainFromEmail,
  findAuthAccountByEmail,
  findEnabledSsoConfig,
  parseSsoRelayState,
  ssoFeatureEnabled,
  ssoSignInDecision,
} from "@/lib/sso";

export async function POST(req: Request) {
  const url = new URL(req.url);
  if (!ssoFeatureEnabled()) {
    return redirectToLogin(url, "sso_disabled");
  }
  const formData = await req.formData().catch(() => null);
  const samlResponse = formData?.get("SAMLResponse");
  const relayState = parseSsoRelayState(
    typeof formData?.get("RelayState") === "string"
      ? String(formData.get("RelayState"))
      : null,
  );

  if (typeof samlResponse !== "string" || !relayState?.domain) {
    return redirectToLogin(url, "saml_invalid");
  }

  const config = await findEnabledSsoConfig(relayState.domain);
  if (
    !config?.ssoDomain ||
    !config.ssoCertificate ||
    !config.ssoEntityId ||
    !config.ssoSignOnUrl
  ) {
    return redirectToLogin(url, "saml_not_configured");
  }

  try {
    const saml = new SAML({
      callbackUrl: SAML_ACS_URL,
      idpCert: normalizeCertificate(config.ssoCertificate),
      idpIssuer: config.ssoEntityId,
      issuer: SAML_SP_ENTITY_ID,
      audience: SAML_SP_ENTITY_ID,
      acceptedClockSkewMs: 120_000,
      identifierFormat: "urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress",
      validateInResponseTo: ValidateInResponseTo.never,
      wantAssertionsSigned: true,
      wantAuthnResponseSigned: false,
    });
    const { profile, loggedOut } = await saml.validatePostResponseAsync({
      SAMLResponse: samlResponse,
    });
    if (loggedOut || !profile) {
      return redirectToLogin(url, "saml_logged_out");
    }

    const email = extractProfileEmail(profile);
    if (!email) {
      return redirectToLogin(url, "saml_email_missing");
    }
    const emailDomain = domainFromEmail(email);
    if (emailDomain !== config.ssoDomain) {
      return redirectToLogin(url, "saml_domain_mismatch");
    }

    const existing = await findAuthAccountByEmail(email);
    const decision = ssoSignInDecision(existing, config);
    if (decision === "refuse") {
      await logAuditEvent({
        action: "sso.login.refused_existing_account",
        userId: config.id,
        actorId: null,
        targetType: "sso_configuration",
        targetId: config.id,
        metadata: { domain: config.ssoDomain },
      }).catch(() => {});
      return redirectToLogin(url, "sso_account_exists");
    }

    const admin = createAdminClient();
    const displayName = extractDisplayName(profile, email);
    const { data: linkData, error: linkError } =
      await admin.auth.admin.generateLink({
        type: "magiclink",
        email,
        options: {
          data: {
            full_name: displayName,
            name: displayName,
            sso_domain: config.ssoDomain,
            sso_provider: config.ssoProviderName ?? "SAML",
          },
        },
      });
    const tokenHash = linkData.properties?.hashed_token;
    if (linkError || !tokenHash) {
      return redirectToLogin(url, "saml_session_failed");
    }
    if (decision === "create") {
      // Mark the new account as created by this SSO setup (app_metadata can't be edited by users).
      const createdId = linkData.user?.id;
      const { error: markError } = createdId
        ? await admin.auth.admin.updateUserById(createdId, {
            app_metadata: { sso_domain: config.ssoDomain },
          })
        : { error: new Error("missing user id") };
      if (markError) {
        return redirectToLogin(url, "saml_session_failed");
      }
    }

    const supabase = await createClient();
    const { data: sessionData, error: verifyError } =
      await supabase.auth.verifyOtp({
        type: "magiclink",
        token_hash: tokenHash,
      });
    if (verifyError) {
      return redirectToLogin(url, "saml_session_failed");
    }

    await logAuditEvent({
      action: "sso.login.succeeded",
      userId: sessionData.user?.id ?? linkData.user?.id ?? null,
      actorId: sessionData.user?.id ?? linkData.user?.id ?? null,
      targetType: "sso_configuration",
      targetId: config.id,
      metadata: {
        domain: config.ssoDomain,
        providerName: config.ssoProviderName,
      },
    });

    return NextResponse.redirect(new URL(relayState.next, url.origin));
  } catch (error) {
    await logAuditEvent({
      action: "sso.login.failed",
      userId: config.id,
      actorId: null,
      targetType: "sso_configuration",
      targetId: config.id,
      metadata: {
        domain: config.ssoDomain,
        error: error instanceof Error ? error.message : "Unknown SAML error",
      },
    }).catch(() => {});
    return redirectToLogin(url, "saml_validation_failed");
  }
}

function redirectToLogin(url: URL, error: string) {
  const target = new URL("/login", url.origin);
  target.searchParams.set("error", error);
  return NextResponse.redirect(target);
}

function extractProfileEmail(profile: Profile) {
  return firstString(
    profile.email,
    profile.mail,
    profile["urn:oid:0.9.2342.19200300.100.1.3"],
    profile.nameID,
  )?.toLowerCase();
}

function extractDisplayName(profile: Profile, email: string) {
  const givenName = firstString(profile.givenName, profile.GivenName);
  const surname = firstString(profile.sn, profile.Surname, profile.lastName);
  const fullName = firstString(
    profile.displayName,
    profile.name,
    profile.cn,
    [givenName, surname].filter(Boolean).join(" "),
  );
  return fullName || email.split("@")[0];
}

function firstString(...values: unknown[]) {
  for (const value of values) {
    if (Array.isArray(value)) {
      const first = value.find(
        (item): item is string => typeof item === "string" && item.trim() !== "",
      );
      if (first) return first.trim();
      continue;
    }
    if (typeof value === "string" && value.trim() !== "") return value.trim();
  }
  return null;
}

function normalizeCertificate(value: string) {
  if (value.includes("BEGIN CERTIFICATE")) return value;
  const compact = value.replace(/\s+/g, "");
  const wrapped = compact.match(/.{1,64}/g)?.join("\n") ?? compact;
  return `-----BEGIN CERTIFICATE-----\n${wrapped}\n-----END CERTIFICATE-----`;
}
