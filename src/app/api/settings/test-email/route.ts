// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { sendProductionTestEmail } from "@/lib/email";

export async function POST() {
  let user;
  try {
    user = await requireUser();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!user.email) {
    return NextResponse.json(
      { error: "Your account does not have an email address to test." },
      { status: 400 },
    );
  }

  const result = await sendProductionTestEmail({
    to: user.email,
    name: user.name ?? user.username,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 503 });
  }

  return NextResponse.json({
    ok: true,
    id: result.id ?? null,
    mocked: result.mocked ?? false,
    recipient: user.email,
  });
}
