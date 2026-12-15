// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { logAuditEvent } from "@/lib/audit-log";
import { requireUser } from "@/lib/auth";
import { serializeContactsCsv } from "@/lib/contacts-csv";
import { prisma } from "@/lib/prisma";

export async function GET() {
  let me;
  try {
    me = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const contacts = await prisma.contact.findMany({
    where: { userId: me.id },
    orderBy: [{ name: "asc" }, { updatedAt: "desc" }],
  });

  await logAuditEvent({
    action: "contacts.exported",
    userId: me.id,
    actorId: me.id,
    targetType: "contacts",
    metadata: { count: contacts.length },
  });

  return new NextResponse(serializeContactsCsv(contacts), {
    headers: {
      "Content-Disposition": 'attachment; filename="slotly-contacts.csv"',
      "Content-Type": "text/csv; charset=utf-8",
    },
  });
}
