// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { billingExempt } from "@/lib/billing-trial";

export const dynamic = "force-dynamic";

/** Whether the signed-in visitor is billing-exempt (super admin). Signed-out visitors get false. */
export async function GET() {
  let exempt = false;
  try {
    const authUser = await getSessionUser();
    if (authUser) {
      const user = await prisma.user.findUnique({ where: { id: authUser.id }, select: { role: true } });
      exempt = billingExempt(user);
    }
  } catch {
    exempt = false;
  }
  return NextResponse.json({ billingExempt: exempt }, { headers: { "Cache-Control": "private, no-store" } });
}
