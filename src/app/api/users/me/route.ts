// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canUseBranding } from "@/lib/plans";
import { logAuditEvent } from "@/lib/audit-log";
import { getCommonTimezones } from "@/lib/timezone";
import { validateUsername } from "@/lib/username";

const PatchSchema = z.object({
  username: z.string().min(1).max(50).optional(),
  name: z.string().min(1).max(120).optional(),
  timezone: z.string().min(1).max(60).optional(),
  image: z.string().url().nullable().optional(),
  companyLogoUrl: z.string().url().nullable().optional(),
  emailSignature: z.string().max(500).nullable().optional(),
  confirmationEmailIntro: z.string().max(300).nullable().optional(),
  reminderEmailIntro: z.string().max(300).nullable().optional(),
});

const VALID_TIMEZONES = new Set(getCommonTimezones());

export async function PATCH(req: Request) {
  let me;
  try {
    me = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = PatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  const update: Prisma.UserUpdateInput = {};

  if (parsed.data.username !== undefined) {
    const v = validateUsername(parsed.data.username);
    if (!v.ok) return NextResponse.json({ error: v.reason }, { status: 400 });
    update.username = v.username;
  }

  if (parsed.data.name !== undefined) {
    update.name = parsed.data.name.trim();
  }

  if (parsed.data.timezone !== undefined) {
    if (!isValidTimezone(parsed.data.timezone)) {
      return NextResponse.json(
        { error: "Pick a time zone from the list." },
        { status: 400 },
      );
    }
    update.timezone = parsed.data.timezone;
  }

  if (parsed.data.image !== undefined) {
    // Restrict to our Supabase storage host (or null to clear).
    if (parsed.data.image !== null) {
      const supabaseHost = new URL(
        process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://invalid.local",
      ).host;
      const incomingHost = (() => {
        try {
          return new URL(parsed.data.image).host;
        } catch {
          return "";
        }
      })();
      // Allow Supabase storage host OR Google OAuth avatar URLs (lh*.googleusercontent.com).
      const ok =
        incomingHost === supabaseHost ||
        incomingHost.endsWith(".googleusercontent.com");
      if (!ok) {
        return NextResponse.json(
          { error: "Image must be uploaded through Slotly." },
          { status: 400 },
        );
      }
    }
    update.image = parsed.data.image;
  }

  if (parsed.data.companyLogoUrl !== undefined) {
    if (!canUseBranding(me)) {
      return NextResponse.json(
        { error: "Company logo branding requires a paid plan." },
        { status: 403 },
      );
    }
    if (parsed.data.companyLogoUrl !== null) {
      const supabaseHost = new URL(
        process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://invalid.local",
      ).host;
      const incomingHost = (() => {
        try {
          return new URL(parsed.data.companyLogoUrl).host;
        } catch {
          return "";
        }
      })();
      if (incomingHost !== supabaseHost) {
        return NextResponse.json(
          { error: "Logo must be uploaded through Slotly." },
          { status: 400 },
        );
      }
    }
    update.companyLogoUrl = parsed.data.companyLogoUrl;
  }

  if (parsed.data.emailSignature !== undefined) {
    if (!canUseBranding(me)) {
      return NextResponse.json(
        { error: "Custom email signatures require a paid plan." },
        { status: 403 },
      );
    }
    update.emailSignature = parsed.data.emailSignature?.trim() || null;
  }

  if (
    parsed.data.confirmationEmailIntro !== undefined ||
    parsed.data.reminderEmailIntro !== undefined
  ) {
    if (!canUseBranding(me)) {
      return NextResponse.json(
        { error: "Custom email copy requires a paid plan." },
        { status: 403 },
      );
    }
    if (parsed.data.confirmationEmailIntro !== undefined) {
      update.confirmationEmailIntro =
        parsed.data.confirmationEmailIntro?.trim() || null;
    }
    if (parsed.data.reminderEmailIntro !== undefined) {
      update.reminderEmailIntro = parsed.data.reminderEmailIntro?.trim() || null;
    }
  }

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
  }

  try {
    const updated = await prisma.user.update({
      where: { id: me.id },
      data: update,
    });
    const changedFields = Object.keys(update);
    await logAuditEvent({
      action: changedFields.includes("companyLogoUrl")
        ? "branding.logo.updated"
        : changedFields.some((field) =>
            [
              "emailSignature",
              "confirmationEmailIntro",
              "reminderEmailIntro",
            ].includes(field),
          )
          ? "branding.email_signature.updated"
        : "profile.updated",
      userId: me.id,
      actorId: me.id,
      targetType: "user",
      targetId: me.id,
      metadata: { fields: changedFields },
    });
    return NextResponse.json({
      user: {
        id: updated.id,
        username: updated.username,
        name: updated.name,
        timezone: updated.timezone,
        image: updated.image,
        companyLogoUrl: updated.companyLogoUrl,
        emailSignature: updated.emailSignature,
        confirmationEmailIntro: updated.confirmationEmailIntro,
        reminderEmailIntro: updated.reminderEmailIntro,
      },
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      const target = err.meta?.target as string[] | string | undefined;
      const hit = Array.isArray(target) ? target.join(",") : target ?? "";
      if (hit.includes("username")) {
        return NextResponse.json(
          { error: "That handle is already taken." },
          { status: 409 },
        );
      }
    }
    return NextResponse.json({ error: "Update failed." }, { status: 500 });
  }
}

function isValidTimezone(tz: string): boolean {
  if (VALID_TIMEZONES.has(tz)) return true;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
