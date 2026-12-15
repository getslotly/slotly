// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { getHostAnalytics } from "@/lib/api-analytics";
import { logAuditEvent } from "@/lib/audit-log";
import {
  analyticsExportFilename,
  buildAnalyticsCsvReport,
} from "@/lib/analytics-export";
import { requireUser } from "@/lib/auth";
import { parseHostDateParam } from "@/lib/date-params";

const DaysSchema = z.coerce.number().int().min(1).max(365).default(30);

export async function GET(req: Request) {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const parsedDays = DaysSchema.safeParse(url.searchParams.get("days") ?? 30);
  if (!parsedDays.success) {
    return NextResponse.json(
      { error: "Days must be an integer between 1 and 365." },
      { status: 400 },
    );
  }
  const fromInput = url.searchParams.get("from")?.trim() ?? "";
  const toInput = url.searchParams.get("to")?.trim() ?? "";
  const timeZone = user.timezone || "America/Chicago";
  const parsedFrom = parseHostDateParam(fromInput, "start", timeZone);
  const parsedTo = parseHostDateParam(toInput, "end", timeZone);
  if (parsedFrom === "invalid" || parsedTo === "invalid") {
    return NextResponse.json(
      { error: "Dates must use YYYY-MM-DD format." },
      { status: 400 },
    );
  }
  if (parsedFrom && parsedTo && parsedFrom > parsedTo) {
    return NextResponse.json(
      { error: "Start date must be before end date." },
      { status: 400 },
    );
  }

  const analytics = await getHostAnalytics(user.id, parsedDays.data, {
    from: parsedFrom,
    to: parsedTo,
  });

  await logAuditEvent({
    action: "analytics.exported",
    userId: user.id,
    actorId: user.id,
    targetType: "analytics",
    metadata: {
      days: analytics.window.days,
      start: analytics.window.start,
      end: analytics.window.end,
      from: fromInput || null,
      to: toInput || null,
    },
  });

  const csv = buildAnalyticsCsvReport({
    analytics,
    identity: user.email ?? user.username,
  });

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${analyticsExportFilename(
        user.username,
        analytics.window.days,
      )}"`,
    },
  });
}
