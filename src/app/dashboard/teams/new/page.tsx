// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { canUseTeams } from "@/lib/teams";
import { TeamCreateForm } from "@/components/dashboard/team-create-form";

export const metadata = { title: "New team" };

export default async function NewTeamPage() {
  const user = await requireUser();
  if (!canUseTeams(user)) {
    redirect("/dashboard/teams");
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <Link
        href="/dashboard/teams"
        className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-[#315CF6]"
      >
        <ChevronLeft className="h-4 w-4" /> Teams
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Create a team</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          You'll be the owner. Add members on the next screen.
        </p>
      </div>
      <TeamCreateForm />
    </div>
  );
}
