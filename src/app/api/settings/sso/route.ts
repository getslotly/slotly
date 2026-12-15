// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { logAuditEvent } from "@/lib/audit-log";
import { canUseSso } from "@/lib/plans";
import { SSO_DISABLED_MESSAGE, isPublicEmailDomain, ssoFeatureEnabled } from "@/lib/sso";
import { prisma } from "@/lib/prisma";
import { SAML_ACS_URL, SAML_SP_ENTITY_ID } from "@/lib/sso";

const SaveSchema = z.object({
  domain: z.string().trim().min(3).max(253),
  providerName: z.string().trim().min(2).max(80),
  entityId: z.string().trim().min(6).max(500),
  signOnUrl: z.string().trim().url().max(500),
  certificate: z.string().trim().min(80).max(12000),
  enabled: z.boolean(),
  enforced: z.boolean(),
});

const PatchSchema = z.object({
  enabled: z.boolean(),
  enforced: z.boolean(),
});

export async function POST(req: Request) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!ssoFeatureEnabled()) {
    return NextResponse.json({ error: SSO_DISABLED_MESSAGE }, { status: 403 });
  }
  if (!canUseSso(user)) {
    return NextResponse.json(
      { error: "SAML SSO requires the Team plan." },
      { status: 403 },
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = SaveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid SSO configuration." }, { status: 400 });
  }

  const domain = normalizeDomain(parsed.data.domain);
  const domainError = validateDomain(domain);
  if (domainError) {
    return NextResponse.json({ error: domainError }, { status: 400 });
  }
  if (!looksLikeCertificate(parsed.data.certificate)) {
    return NextResponse.json(
      { error: "Paste a valid X.509 certificate from your identity provider." },
      { status: 400 },
    );
  }

  try {
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        ssoDomain: domain,
        ssoProviderName: parsed.data.providerName,
        ssoEntityId: parsed.data.entityId,
        ssoSignOnUrl: parsed.data.signOnUrl,
        ssoCertificate: parsed.data.certificate,
        ssoEnabled: parsed.data.enabled,
        ssoEnforced: parsed.data.enabled ? parsed.data.enforced : false,
        ssoConfiguredAt: new Date(),
      },
      select: ssoSelect,
    });
    await logAuditEvent({
      action: "sso.configuration.updated",
      userId: user.id,
      actorId: user.id,
      targetType: "sso_configuration",
      targetId: user.id,
      metadata: { domain, providerName: parsed.data.providerName },
    });
    return NextResponse.json({ sso: serializeSso(updated) });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "That SSO domain is already configured for another account." },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: "Could not save SSO configuration." },
      { status: 500 },
    );
  }
}

export async function PATCH(req: Request) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!ssoFeatureEnabled()) {
    return NextResponse.json({ error: SSO_DISABLED_MESSAGE }, { status: 403 });
  }
  if (!canUseSso(user)) {
    return NextResponse.json(
      { error: "SAML SSO requires the Team plan." },
      { status: 403 },
    );
  }
  if (!user.ssoDomain || !user.ssoEntityId || !user.ssoSignOnUrl || !user.ssoCertificate) {
    return NextResponse.json(
      { error: "Save identity provider metadata before enabling SSO." },
      { status: 400 },
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = PatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid SSO state." }, { status: 400 });
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      ssoEnabled: parsed.data.enabled,
      ssoEnforced: parsed.data.enabled ? parsed.data.enforced : false,
    },
    select: ssoSelect,
  });
  await logAuditEvent({
    action: "sso.state.updated",
    userId: user.id,
    actorId: user.id,
    targetType: "sso_configuration",
    targetId: user.id,
    metadata: {
      enabled: updated.ssoEnabled,
      enforced: updated.ssoEnforced,
      domain: updated.ssoDomain,
    },
  });
  return NextResponse.json({ sso: serializeSso(updated) });
}

export async function DELETE() {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const domain = user.ssoDomain;
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      ssoDomain: null,
      ssoProviderName: null,
      ssoEntityId: null,
      ssoSignOnUrl: null,
      ssoCertificate: null,
      ssoEnabled: false,
      ssoEnforced: false,
      ssoConfiguredAt: null,
    },
    select: ssoSelect,
  });
  if (domain) {
    await logAuditEvent({
      action: "sso.configuration.removed",
      userId: user.id,
      actorId: user.id,
      targetType: "sso_configuration",
      targetId: user.id,
      metadata: { domain },
    });
  }
  return NextResponse.json({ sso: serializeSso(updated) });
}

const ssoSelect = {
  ssoDomain: true,
  ssoProviderName: true,
  ssoEntityId: true,
  ssoSignOnUrl: true,
  ssoCertificate: true,
  ssoEnabled: true,
  ssoEnforced: true,
  ssoConfiguredAt: true,
} satisfies Prisma.UserSelect;

function serializeSso(sso: {
  ssoDomain: string | null;
  ssoProviderName: string | null;
  ssoEntityId: string | null;
  ssoSignOnUrl: string | null;
  ssoCertificate: string | null;
  ssoEnabled: boolean;
  ssoEnforced: boolean;
  ssoConfiguredAt: Date | null;
}) {
  return {
    domain: sso.ssoDomain,
    providerName: sso.ssoProviderName,
    entityId: sso.ssoEntityId,
    signOnUrl: sso.ssoSignOnUrl,
    certificate: sso.ssoCertificate,
    enabled: sso.ssoEnabled,
    enforced: sso.ssoEnforced,
    configuredAt: sso.ssoConfiguredAt?.toISOString() ?? null,
    serviceProviderEntityId: SAML_SP_ENTITY_ID,
    assertionConsumerServiceUrl: SAML_ACS_URL,
  };
}

function normalizeDomain(value: string) {
  return value
    .trim()
    .replace(/^@/, "")
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .replace(/\.$/, "")
    .toLowerCase();
}

function validateDomain(domain: string) {
  if (domain.includes(":") || domain.includes("_")) {
    return "Enter a bare email domain without ports or underscores.";
  }
  const labels = domain.split(".");
  if (labels.length < 2) return "Enter a full email domain, such as example.com.";
  if (isPublicEmailDomain(domain)) {
    return "Use your organization's own email domain, not a public email provider.";
  }
  if (
    labels.some(
      (label) =>
        label.length < 1 ||
        label.length > 63 ||
        label.startsWith("-") ||
        label.endsWith("-") ||
        !/^[a-z0-9-]+$/.test(label),
    )
  ) {
    return "Enter a valid email domain.";
  }
  return null;
}

function looksLikeCertificate(value: string) {
  const compact = value.replace(/\s+/g, "");
  return (
    value.includes("BEGIN CERTIFICATE") ||
    /^[A-Za-z0-9+/=]+$/.test(compact)
  );
}
