// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { listGoogleCalendars } from "@/lib/google-calendar";
import { listOutlookCalendars } from "@/lib/outlook-calendar";

const QuerySchema = z.object({
  provider: z.enum(["google", "outlook"]),
});

export async function GET(req: Request) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const parsed = QuerySchema.safeParse({
    provider: url.searchParams.get("provider"),
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid provider" }, { status: 400 });
  }

  try {
    const calendars =
      parsed.data.provider === "google"
        ? await listGoogleCalendars(user.id)
        : await listOutlookCalendars(user.id);
    return NextResponse.json({ calendars });
  } catch (error) {
    console.error("[calendar-list] failed", error);
    return NextResponse.json(
      { error: "Could not load calendars." },
      { status: 500 },
    );
  }
}
