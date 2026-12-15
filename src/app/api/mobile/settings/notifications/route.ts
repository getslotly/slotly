// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { mobileAuthErrorResponse, requireMobileUser } from "@/lib/mobile-auth";
import { prisma } from "@/lib/prisma";

const MobileNotificationSchema = z.object({
  inviteeEmailNotificationsEnabled: z.boolean(),
  inviteeSmsNotificationsEnabled: z.boolean(),
  hostBookingEmailsEnabled: z.boolean(),
});

export async function PATCH(req: Request) {
  let user;
  try {
    user = await requireMobileUser(req);
  } catch (error) {
    return mobileAuthErrorResponse(error);
  }

  const body = await req.json().catch(() => null);
  const parsed = MobileNotificationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid notification settings." }, { status: 400 });
  }

  const preferences = await prisma.user.update({
    where: { id: user.id },
    data: parsed.data,
    select: {
      inviteeEmailNotificationsEnabled: true,
      inviteeSmsNotificationsEnabled: true,
      hostBookingEmailsEnabled: true,
    },
  });

  return NextResponse.json({ data: preferences });
}
