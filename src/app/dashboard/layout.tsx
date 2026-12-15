// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { Sidebar } from "@/components/dashboard/sidebar";
import { OnboardingTour } from "@/components/dashboard/onboarding-tour";
import { DashboardTopActions } from "@/components/dashboard/top-actions";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canUseTeams } from "@/lib/teams";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  const showTeams =
    canUseTeams(user) ||
    (await prisma.teamMembership.count({
      where: { userId: user.id, active: true },
    })) > 0;

  return (
    <div className="relative flex h-dvh overflow-hidden bg-[linear-gradient(135deg,#F8FBFF_0%,#FFFFFF_45%,#EEF4FF_100%)]">
      <div className="bg-slotly-grid bg-slotly-grid-fade pointer-events-none absolute inset-x-0 top-0 h-[640px] opacity-70" />
      <Sidebar username={user.username} role={user.role} showTeams={showTeams} />
      <main className="relative h-dvh min-w-0 flex-1 overflow-y-auto pt-16 md:pt-0">
        <DashboardTopActions />
        <div className="mx-auto w-full max-w-[1600px] px-4 pb-8 pt-5 sm:px-6 md:px-8 md:py-10">
          {children}
        </div>
      </main>
      <OnboardingTour
        initialCompleted={Boolean(user.onboardingTourCompletedAt)}
        showTeams={showTeams}
      />
    </div>
  );
}
