// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { mobileAuthErrorResponse, requireMobileUser } from "@/lib/mobile-auth";
import { prisma } from "@/lib/prisma";

const UpdateMobileProfileSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  timezone: z.string().trim().min(1).max(80).optional(),
});

export async function GET(req: Request) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  return NextResponse.json({
    data: {
      id: user.id,
      email: user.email,
      username: user.username,
      name: user.name,
      image: user.image,
      plan: user.plan,
      role: user.role,
      timezone: user.timezone,
      inviteeEmailNotificationsEnabled: user.inviteeEmailNotificationsEnabled,
      inviteeSmsNotificationsEnabled: user.inviteeSmsNotificationsEnabled,
      hostBookingEmailsEnabled: user.hostBookingEmailsEnabled,
    },
  });
}

export async function PATCH(req: Request) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  const body = await req.json().catch(() => null);
  const parsed = UpdateMobileProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid profile input." },
      { status: 400 },
    );
  }

  const nextTimezone = parsed.data.timezone ?? user.timezone;
  if (!isValidTimezone(nextTimezone)) {
    return NextResponse.json({ error: "Pick a valid timezone." }, { status: 400 });
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      ...(parsed.data.name ? { name: parsed.data.name } : {}),
      timezone: nextTimezone,
    },
    select: {
      id: true,
      email: true,
      username: true,
      name: true,
      image: true,
      plan: true,
      role: true,
      timezone: true,
      inviteeEmailNotificationsEnabled: true,
      inviteeSmsNotificationsEnabled: true,
      hostBookingEmailsEnabled: true,
    },
  });

  return NextResponse.json({ data: updated });
}

function isValidTimezone(timezone: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}
