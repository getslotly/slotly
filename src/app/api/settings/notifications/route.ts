// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const PatchSchema = z.object({
  inviteeEmailNotificationsEnabled: z.boolean(),
  inviteeSmsNotificationsEnabled: z.boolean(),
  hostBookingEmailsEnabled: z.boolean(),
});

export async function PATCH(req: Request) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = PatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: parsed.data,
    select: {
      inviteeEmailNotificationsEnabled: true,
      inviteeSmsNotificationsEnabled: true,
      hostBookingEmailsEnabled: true,
    },
  });

  return NextResponse.json({ preferences: updated });
}
