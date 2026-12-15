// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { NextResponse } from "next/server";
import { getDeploymentStatus } from "@/lib/deployment-status";

export function GET() {
  return NextResponse.json(getDeploymentStatus(), {
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
