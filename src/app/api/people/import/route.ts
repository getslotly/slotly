// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { z } from "zod";
import { logAuditEvent } from "@/lib/audit-log";
import { requireUser } from "@/lib/auth";
import { parseContactsCsv } from "@/lib/contacts-csv";
import { prisma } from "@/lib/prisma";

const ContactRowSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(160).optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  company: z.string().trim().max(120).optional().or(z.literal("")),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
});

export async function POST(req: Request) {
  let me;
  try {
    me = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const formData = await req.formData().catch(() => null);
  const file = formData?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Upload a CSV file." }, { status: 400 });
  }
  if (file.size > 1024 * 1024) {
    return NextResponse.json(
      { error: "CSV files must be 1 MB or smaller." },
      { status: 400 },
    );
  }

  let rows;
  try {
    rows = parseContactsCsv(await file.text());
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid CSV." },
      { status: 400 },
    );
  }

  if (rows.length === 0) {
    return NextResponse.json({ error: "No contacts found in CSV." }, { status: 400 });
  }
  if (rows.length > 500) {
    return NextResponse.json(
      { error: "Import up to 500 contacts at a time." },
      { status: 400 },
    );
  }

  let created = 0;
  let updated = 0;
  const skipped: string[] = [];

  for (const [index, row] of rows.entries()) {
    const parsed = ContactRowSchema.safeParse(row);
    if (!parsed.success) {
      skipped.push(`Row ${index + 2}: invalid contact details`);
      continue;
    }

    const data = {
      name: parsed.data.name,
      email: parsed.data.email ? parsed.data.email.toLowerCase() : null,
      phone: parsed.data.phone || null,
      company: parsed.data.company || null,
      notes: parsed.data.notes || null,
    };

    if (data.email) {
      const existing = await prisma.contact.findUnique({
        where: { userId_email: { userId: me.id, email: data.email } },
        select: { id: true },
      });
      if (existing) {
        await prisma.contact.update({ where: { id: existing.id }, data });
        updated += 1;
      } else {
        await prisma.contact.create({ data: { userId: me.id, ...data } });
        created += 1;
      }
      continue;
    }

    await prisma.contact.create({ data: { userId: me.id, ...data } });
    created += 1;
  }

  await logAuditEvent({
    action: "contacts.imported",
    userId: me.id,
    actorId: me.id,
    targetType: "contacts",
    metadata: { created, updated, skipped: skipped.length },
  });

  return NextResponse.json({
    data: {
      created,
      updated,
      skipped,
    },
  });
}
