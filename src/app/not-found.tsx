// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center px-6">
      <div className="text-center">
        <p className="text-sm font-medium text-muted-foreground">404</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">
          We couldn't find that page
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          The link may be broken, or the event type may have been removed.
        </p>
        <Button asChild className="mt-6">
          <Link href="/">Back to Slotly</Link>
        </Button>
      </div>
    </div>
  );
}
