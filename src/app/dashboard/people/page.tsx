// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { UsersRound } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PeopleManager } from "@/components/dashboard/people-manager";

export const metadata = { title: "People" };

export default async function PeoplePage() {
  const user = await requireUser();
  const contacts = await prisma.contact.findMany({
    where: { userId: user.id },
    orderBy: [{ updatedAt: "desc" }, { name: "asc" }],
  });

  const withEmail = contacts.filter((contact) => contact.email).length;
  const withPhone = contacts.filter((contact) => contact.phone).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">People</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Add contacts you schedule with often.
          </p>
        </div>
        <div className="grid w-full grid-cols-1 gap-2 min-[420px]:grid-cols-3 sm:w-auto sm:min-w-[360px]">
          {[
            { label: "Total", value: contacts.length },
            { label: "Emails", value: withEmail },
            { label: "Phones", value: withPhone },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-lg border border-[#DCE8FF] bg-white px-3 py-2 text-center"
            >
              <p className="text-lg font-semibold">{stat.value}</p>
              <p className="text-[11px] font-medium uppercase text-muted-foreground">
                {stat.label}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-lg border border-[#315CF6]/20 bg-gradient-to-r from-[#5B8CFF]/10 via-[#315CF6]/10 to-[#EEF4FF] p-5">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white text-[#315CF6] shadow-sm">
            <UsersRound className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-semibold">People connects the scheduling loop</p>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
              Start with saved contacts now. Later, this can power quick booking
              invites, CRM-style notes, import/export, and guest history.
            </p>
          </div>
        </div>
      </div>

      <PeopleManager contacts={contacts} />
    </div>
  );
}
