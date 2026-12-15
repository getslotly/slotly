// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { redirect } from "next/navigation";
import { Clock, ChevronRight } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { findVerifiedCustomDomainUser } from "@/lib/custom-domains";

export default async function PublicProfilePage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const headerList = await headers();
  const customDomainUser = await findVerifiedCustomDomainUser(
    headerList.get("host"),
  );
  if (customDomainUser) {
    const eventType = await prisma.eventType.findFirst({
      where: { userId: customDomainUser.id, slug: username, active: true },
      select: { slug: true },
    });
    if (eventType) {
      redirect(`/${customDomainUser.username}/${eventType.slug}`);
    }
  }

  const user = await prisma.user.findUnique({
    where: { username },
    include: {
      eventTypes: {
        where: { active: true },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!user) notFound();

  return (
    <div className="relative min-h-screen overflow-hidden bg-[linear-gradient(135deg,#F8FBFF_0%,#FFFFFF_48%,#EEF4FF_100%)]">
      <div className="bg-slotly-grid bg-slotly-grid-fade pointer-events-none absolute inset-x-0 top-0 h-[520px] opacity-75" />
      <div className="relative mx-auto max-w-2xl px-6 py-16">
        <div className="text-center">
          <div className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-foreground text-2xl font-semibold text-background">
            {(user.name ?? user.username)[0]?.toUpperCase()}
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight">
            {user.name ?? user.username}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Pick a meeting that works for you.
          </p>
        </div>

        <div className="mt-10 space-y-3">
          {user.eventTypes.length === 0 ? (
            <p className="text-center text-sm text-muted-foreground">
              No bookable events yet.
            </p>
          ) : (
            user.eventTypes.map((et) => (
              <Link
                key={et.id}
                href={`/${user.username}/${et.slug}`}
                prefetch={false}
                className="group flex items-center justify-between rounded-lg border border-border bg-background p-5 transition-colors hover:border-foreground/30"
              >
                <div>
                  <p className="font-medium">{et.title}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    {et.duration} minutes
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </Link>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
