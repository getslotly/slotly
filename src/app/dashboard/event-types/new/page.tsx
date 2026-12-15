// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { EventTypeForm } from "@/components/dashboard/event-type-form";
import { requireUser } from "@/lib/auth";
import { canUseAdvancedScheduling } from "@/lib/plans";

export default async function NewEventTypePage() {
  const user = await requireUser();
  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <Link
        href="/dashboard/event-types"
        className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-[#315CF6]"
      >
        <ChevronLeft className="h-4 w-4" /> Event types
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Create event type
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Give it a name and pick how long the meeting should be.
        </p>
      </div>
      <EventTypeForm
        mode="create"
        canUseAdvancedScheduling={canUseAdvancedScheduling(user)}
      />
    </div>
  );
}
