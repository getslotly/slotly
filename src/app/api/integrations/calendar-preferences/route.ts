// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const PatchSchema = z.object({
  provider: z.enum(["google", "outlook"]),
  checkConflictsEnabled: z.boolean(),
  writeEventsEnabled: z.boolean(),
  primaryCalendarId: z.string().min(1).max(512).nullable().optional(),
  conflictCalendarIds: z.array(z.string().min(1).max(512)).max(20).optional(),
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

  const data = {
    checkConflictsEnabled: parsed.data.checkConflictsEnabled,
    writeEventsEnabled: parsed.data.writeEventsEnabled,
    ...(parsed.data.primaryCalendarId !== undefined
      ? { primaryCalendarId: parsed.data.primaryCalendarId }
      : {}),
    ...(parsed.data.conflictCalendarIds !== undefined
      ? { conflictCalendarIds: Array.from(new Set(parsed.data.conflictCalendarIds)) }
      : {}),
  };
  const preferences =
    parsed.data.provider === "google"
      ? await prisma.googleCalendarConnection.update({
          where: { userId: user.id },
          data,
          select: {
            checkConflictsEnabled: true,
            writeEventsEnabled: true,
            primaryCalendarId: true,
            conflictCalendarIds: true,
          },
        })
      : await prisma.outlookCalendarConnection.update({
          where: { userId: user.id },
          data,
          select: {
            checkConflictsEnabled: true,
            writeEventsEnabled: true,
            primaryCalendarId: true,
            conflictCalendarIds: true,
          },
        });

  return NextResponse.json({ preferences });
}
