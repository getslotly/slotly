// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { revokeAndDeleteOutlookConnection } from "@/lib/outlook-calendar";

export async function POST() {
  let me;
  try {
    me = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await revokeAndDeleteOutlookConnection(me.id);
  return NextResponse.json({ ok: true });
}
