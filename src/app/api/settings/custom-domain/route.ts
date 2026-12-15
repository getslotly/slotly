// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { randomBytes } from "crypto";
import { resolve4, resolveCname, resolveTxt } from "dns/promises";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { logAuditEvent } from "@/lib/audit-log";
import { canUseCustomDomain } from "@/lib/plans";
import { prisma } from "@/lib/prisma";
import { BOOKING_HOST, isBookingHostOrSubdomain } from "@/lib/urls";
import {
  addVercelProjectDomain,
  removeVercelProjectDomain,
} from "@/lib/vercel-domains";

export const runtime = "nodejs";

const SaveSchema = z.object({
  domain: z.string().trim().min(3).max(253),
});
const VERCEL_APEX_A_RECORD = "76.76.21.21";

export async function GET() {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const dns =
    user.customDomain && user.customDomainVerificationToken
      ? await checkDomainDns({
          domain: user.customDomain,
          token: user.customDomainVerificationToken,
        })
      : null;

  return NextResponse.json({
    customDomain: serializeCustomDomain(user, null, dns),
  });
}

export async function POST(req: Request) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canUseCustomDomain(user)) {
    return NextResponse.json(
      { error: "Custom domains require a Standard or Team plan." },
      { status: 403 },
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = SaveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid domain." }, { status: 400 });
  }
  const domain = normalizeDomain(parsed.data.domain);
  const domainError = validateDomain(domain);
  if (domainError) {
    return NextResponse.json({ error: domainError }, { status: 400 });
  }

  const token =
    user.customDomain?.toLowerCase() === domain.toLowerCase() &&
    user.customDomainVerificationToken
      ? user.customDomainVerificationToken
      : `slotly-${randomBytes(16).toString("hex")}`;

  try {
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        customDomain: domain,
        customDomainStatus: "PENDING",
        customDomainVerificationToken: token,
        customDomainVerifiedAt: null,
      },
      select: customDomainSelect,
    });
    await logAuditEvent({
      action: "custom_domain.saved",
      userId: user.id,
      actorId: user.id,
      targetType: "custom_domain",
      targetId: user.id,
      metadata: { domain },
    });
    return NextResponse.json({ customDomain: serializeCustomDomain(updated) });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "That domain is already connected to another Slotly account." },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: "Could not save custom domain." },
      { status: 500 },
    );
  }
}

export async function PATCH() {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canUseCustomDomain(user)) {
    return NextResponse.json(
      { error: "Custom domains require a Standard or Team plan." },
      { status: 403 },
    );
  }
  if (!user.customDomain || !user.customDomainVerificationToken) {
    return NextResponse.json(
      { error: "Add a custom domain before verifying DNS." },
      { status: 400 },
    );
  }

  const result = await checkDomainDns({
    domain: user.customDomain,
    token: user.customDomainVerificationToken,
  });
  if (!result.ok) {
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { customDomainStatus: "PENDING", customDomainVerifiedAt: null },
      select: customDomainSelect,
    });
    return NextResponse.json(
      {
        error: result.error,
        customDomain: serializeCustomDomain(updated, null, result),
      },
      { status: 400 },
    );
  }

  const vercel = await addVercelProjectDomain(user.customDomain);
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      customDomainStatus: "VERIFIED",
      customDomainVerifiedAt: new Date(),
    },
    select: customDomainSelect,
  });
  await logAuditEvent({
    action: "custom_domain.verified",
    userId: user.id,
    actorId: user.id,
    targetType: "custom_domain",
    targetId: user.id,
    metadata: {
      domain: user.customDomain,
      vercelConfigured: vercel.configured,
      vercelOk: vercel.ok,
    },
  });
  return NextResponse.json({
    customDomain: serializeCustomDomain(updated, vercel),
  });
}

export async function DELETE() {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const domain = user.customDomain;
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      customDomain: null,
      customDomainStatus: "NOT_CONFIGURED",
      customDomainVerificationToken: null,
      customDomainVerifiedAt: null,
    },
    select: customDomainSelect,
  });
  const vercel = domain ? await removeVercelProjectDomain(domain) : null;
  if (domain) {
    await logAuditEvent({
      action: "custom_domain.removed",
      userId: user.id,
      actorId: user.id,
      targetType: "custom_domain",
      targetId: user.id,
      metadata: {
        domain,
        vercelConfigured: vercel?.configured ?? false,
        vercelOk: vercel?.ok ?? true,
      },
    });
  }
  return NextResponse.json({ customDomain: serializeCustomDomain(updated, vercel) });
}

const customDomainSelect = {
  customDomain: true,
  customDomainStatus: true,
  customDomainVerificationToken: true,
  customDomainVerifiedAt: true,
} satisfies Prisma.UserSelect;

function serializeCustomDomain(domain: {
  customDomain: string | null;
  customDomainStatus: string;
  customDomainVerificationToken: string | null;
  customDomainVerifiedAt: Date | null;
}, vercel?: { ok: boolean; configured: boolean; message: string } | null, dns?: Awaited<ReturnType<typeof checkDomainDns>> | null) {
  return {
    domain: domain.customDomain,
    status: domain.customDomainStatus,
    verificationToken: domain.customDomainVerificationToken,
    verifiedAt: domain.customDomainVerifiedAt?.toISOString() ?? null,
    cnameTarget: BOOKING_HOST,
    apexATarget: VERCEL_APEX_A_RECORD,
    txtHost: domain.customDomain ? `_slotly-domain.${domain.customDomain}` : null,
    dns: dns
      ? {
          ok: dns.ok,
          routingOk: dns.routingOk,
          txtOk: dns.txtOk,
          cnameRecords: dns.cnameRecords,
          aRecords: dns.aRecords,
          txtRecords: dns.txtRecords,
          error: dns.ok ? null : dns.error,
        }
      : null,
    vercel: vercel
      ? {
          configured: vercel.configured,
          ok: vercel.ok,
          message: vercel.message,
        }
      : null,
  };
}

function normalizeDomain(value: string) {
  return value
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .replace(/\.$/, "")
    .toLowerCase();
}

function validateDomain(domain: string) {
  if (isBookingHostOrSubdomain(domain)) {
    return "Use your own domain, not this site's booking domain.";
  }
  if (domain.includes(":") || domain.includes("_")) {
    return "Enter a bare domain or subdomain without ports or underscores.";
  }
  const labels = domain.split(".");
  if (labels.length < 2) return "Enter a full domain, such as book.example.com.";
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
    return "Enter a valid domain name.";
  }
  return null;
}

async function checkDomainDns({
  domain,
  token,
}: {
  domain: string;
  token: string;
}) {
  const [cnameResult, aResult, txtResult] = await Promise.allSettled([
    resolveCname(domain),
    resolve4(domain),
    resolveTxt(`_slotly-domain.${domain}`),
  ]);
  const cnameRecords =
    cnameResult.status === "fulfilled"
      ? cnameResult.value.map((record) => record.replace(/\.$/, "").toLowerCase())
      : [];
  const aRecords = aResult.status === "fulfilled" ? aResult.value : [];
  const txtRecords =
    txtResult.status === "fulfilled"
      ? txtResult.value.map((record) => record.join(""))
      : [];
  const expectedCname = BOOKING_HOST.split(":")[0].toLowerCase();
  const cnameOk = cnameRecords.some(
    (record) => record === expectedCname || record.endsWith(`.${expectedCname}`),
  );
  const apexAOk = aRecords.includes(VERCEL_APEX_A_RECORD);
  const routingOk = cnameOk || apexAOk;
  const txtOk = txtRecords.some((record) => record === token);
  if (!routingOk || !txtOk) {
    return {
      ok: false as const,
      routingOk,
      txtOk,
      cnameRecords,
      aRecords,
      txtRecords,
      error: [
        routingOk
          ? null
          : `CNAME must point to ${expectedCname}, or apex A record must point to ${VERCEL_APEX_A_RECORD}.`,
        txtOk ? null : "TXT verification token was not found.",
      ]
        .filter(Boolean)
        .join(" "),
    };
  }
  return {
    ok: true as const,
    routingOk,
    txtOk,
    cnameRecords,
    aRecords,
    txtRecords,
  };
}
