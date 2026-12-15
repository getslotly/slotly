// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Crown } from "lucide-react";
import { Sidebar } from "@/components/dashboard/sidebar";
import { LaunchSetupSection } from "@/components/admin/launch-setup";
import { requireSuperAdmin, ForbiddenError } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata = { title: "Launch setup" };

export default async function AdminSetupPage() {
  let admin;
  try {
    admin = await requireSuperAdmin();
  } catch (err) {
    if (err instanceof ForbiddenError) notFound();
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      redirect("/login");
    }
    throw err;
  }

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar username={admin.username} role={admin.role} />
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-6xl space-y-10 px-8 py-10">
          <div>
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-[#315CF6]"
            >
              <ArrowLeft className="h-4 w-4" /> Admin overview
            </Link>
            <p className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-[#315CF6]">
              <Crown className="h-3.5 w-3.5" /> Super admin
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">
              Launch setup
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Production readiness, provider setup, redirect URLs and email
              delivery for this Slotly deployment. Only super admins see this.
            </p>
          </div>
          <LaunchSetupSection admin={admin} />
        </div>
      </main>
    </div>
  );
}
