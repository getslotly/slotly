// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  Calendar,
  CalendarClock,
  Crown,
  ExternalLink,
  Shield,
  Trash2,
  Users,
} from "lucide-react";
import { Sidebar } from "@/components/dashboard/sidebar";
import { DeletionRequestReviewButton } from "@/components/admin/deletion-request-review-button";
import { requireSuperAdmin, ForbiddenError } from "@/lib/auth";
import { daysLeft, requestDueAt } from "@/lib/account-deletion";
import { prisma } from "@/lib/prisma";
import { displayBookingPath } from "@/lib/urls";

export const dynamic = "force-dynamic";

export const metadata = { title: "Admin" };

export default async function AdminPage() {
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

  const [
    userCount,
    eventTypeCount,
    upcomingCount,
    totalBookings,
    users,
    recentBookings,
    deletionRequestLogs,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.eventType.count(),
    prisma.booking.count({
      where: { status: "CONFIRMED", startTime: { gte: new Date() } },
    }),
    prisma.booking.count(),
    prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        _count: { select: { eventTypes: true } },
      },
    }),
    prisma.booking.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
      include: {
        eventType: { include: { user: true } },
        teamEventType: { include: { team: true } },
        assignedHost: true,
      },
    }),
    prisma.auditLog.findMany({
      where: { action: "account.deletion.requested" },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            username: true,
            email: true,
            createdAt: true,
          },
        },
      },
    }),
  ]);

  const openDeletionRequests = deletionRequestLogs.filter(
    (log) =>
      auditMetadataValue(log.metadata, "status") !== "reviewed" &&
      auditMetadataValue(log.metadata, "status") !== "closed",
  );

  const bookingCountsByUser = await prisma.booking.groupBy({
    by: ["eventTypeId"],
    where: { eventTypeId: { not: null } },
    _count: { _all: true },
  });
  const eventTypeOwners = await prisma.eventType.findMany({
    where: {
      id: {
        in: bookingCountsByUser
          .map((b) => b.eventTypeId)
          .filter((id): id is string => Boolean(id)),
      },
    },
    select: { id: true, userId: true },
  });
  const userBookings = new Map<string, number>();
  for (const row of bookingCountsByUser) {
    const owner = eventTypeOwners.find((e) => e.id === row.eventTypeId);
    if (!owner) continue;
    userBookings.set(
      owner.userId,
      (userBookings.get(owner.userId) ?? 0) + row._count._all,
    );
  }

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar username={admin.username} role={admin.role} />
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-6xl px-8 py-10 space-y-10">
          <div className="flex items-center justify-between">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-[#315CF6]">
                <Crown className="h-3.5 w-3.5" /> Super admin
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight">
                Slotly · admin overview
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Platform-wide view of users, event types, and bookings.
              </p>
            </div>
            <Link
              href="/admin/setup"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#DCE8FF] bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-[#EEF4FF] hover:text-[#315CF6]"
            >
              <Shield className="h-4 w-4" /> Launch setup
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Users"
              value={userCount}
              icon={<Users className="h-4 w-4" />}
            />
            <StatCard
              label="Event types"
              value={eventTypeCount}
              icon={<CalendarClock className="h-4 w-4" />}
            />
            <StatCard
              label="Upcoming bookings"
              value={upcomingCount}
              icon={<Calendar className="h-4 w-4" />}
            />
            <StatCard
              label="Total bookings"
              value={totalBookings}
              icon={<Calendar className="h-4 w-4" />}
            />
            <StatCard
              label="Deletion reviews"
              value={openDeletionRequests.length}
              icon={<Trash2 className="h-4 w-4" />}
            />
          </div>

          <section>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-medium">Deletion requests</h2>
              <p className="text-xs text-muted-foreground">
                {openDeletionRequests.length} awaiting review
              </p>
            </div>
            {openDeletionRequests.length === 0 ? (
              <div className="mt-3 rounded-lg border border-dashed border-[#AFC7FF] p-8 text-center text-sm text-muted-foreground">
                No open deletion requests.
              </div>
            ) : (
              <div className="mt-3 overflow-hidden rounded-lg border border-[#DCE8FF]">
                <table className="w-full text-sm">
                  <thead className="bg-[#EEF4FF]/70 text-left text-xs uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">User</th>
                      <th className="px-4 py-2.5 font-medium">Requested</th>
                      <th className="px-4 py-2.5 font-medium">Delete by</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                      <th className="px-4 py-2.5"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE8FF]">
                    {openDeletionRequests.map((request) => (
                      <tr key={request.id}>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">
                            {request.user?.name ??
                              request.user?.username ??
                              "Deleted user"}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {request.user?.email ?? request.targetId ?? "Unknown account"}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {request.createdAt.toLocaleString(undefined, {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-slate-900">
                          {(() => {
                            const due = requestDueAt(request);
                            const left = daysLeft(due);
                            return `${due.toISOString().slice(0, 10)} (${left < 0 ? `${-left} days overdue` : `${left} days left`})`;
                          })()}
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-md bg-[#EA580C]/10 px-2 py-0.5 text-xs font-medium text-[#EA580C]">
                            review required
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <DeletionRequestReviewButton id={request.id} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-medium">All users</h2>
              <p className="text-xs text-muted-foreground">
                {users.length} of {userCount} shown · newest first
              </p>
            </div>
            <div className="mt-3 overflow-hidden rounded-lg border border-[#DCE8FF]">
              <table className="w-full text-sm">
                <thead className="bg-[#EEF4FF]/70 text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">User</th>
                    <th className="px-4 py-2.5 font-medium">Role</th>
                    <th className="px-4 py-2.5 text-right font-medium">
                      Events
                    </th>
                    <th className="px-4 py-2.5 text-right font-medium">
                      Bookings
                    </th>
                    <th className="px-4 py-2.5 font-medium">Joined</th>
                    <th className="px-4 py-2.5"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE8FF]">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {u.name ?? u.username}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {u.email}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <RoleBadge role={u.role} />
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {u._count.eventTypes}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {userBookings.get(u.id) ?? 0}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {u.createdAt.toLocaleDateString(undefined, {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                        })}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/${u.username}`}
                          target="_blank"
                          className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-[#315CF6]"
                        >
                          @{u.username}
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-medium">Recent bookings</h2>
              <p className="text-xs text-muted-foreground">
                Last 20 across all hosts
              </p>
            </div>
            {recentBookings.length === 0 ? (
              <div className="mt-3 rounded-lg border border-dashed border-[#AFC7FF] p-8 text-center text-sm text-muted-foreground">
                No bookings yet.
              </div>
            ) : (
              <div className="mt-3 overflow-hidden rounded-lg border border-[#DCE8FF]">
                <table className="w-full text-sm">
                  <thead className="bg-[#EEF4FF]/70 text-left text-xs uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">When</th>
                      <th className="px-4 py-2.5 font-medium">Host</th>
                      <th className="px-4 py-2.5 font-medium">Event</th>
                      <th className="px-4 py-2.5 font-medium">Guest</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                      <th className="px-4 py-2.5"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE8FF]">
                    {recentBookings.map((b) => {
                      const hostName =
                        b.eventType?.user.name ??
                        b.eventType?.user.username ??
                        b.assignedHost?.name ??
                        b.assignedHost?.username ??
                        b.teamEventType?.team.name ??
                        "Slotly";
                      const hostHandle =
                        b.eventType?.user.username ??
                        b.assignedHost?.username ??
                        b.teamEventType?.team.slug ??
                        "";
                      const eventTitle =
                        b.eventType?.title ?? b.teamEventType?.title ?? "Meeting";
                      const bookingPath = b.eventType
                        ? displayBookingPath(b.eventType.user.username, b.eventType.slug)
                        : b.teamEventType
                          ? `${displayBookingPath("team", b.teamEventType.team.slug)}/${b.teamEventType.slug}`
                          : "";
                      return (
                      <tr key={b.id}>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {b.startTime.toLocaleString(undefined, {
                            month: "short",
                            day: "numeric",
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium">
                            {hostName}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {hostHandle ? `@${hostHandle}` : "team booking"}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium">{eventTitle}</div>
                          <div className="text-xs text-muted-foreground">
                            {bookingPath}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div>{b.guestName}</div>
                          <div className="text-xs text-muted-foreground">
                            {b.guestEmail}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={
                              b.status === "CONFIRMED"
                                ? "rounded-md bg-[#315CF6]/10 px-2 py-0.5 text-xs font-medium text-[#315CF6]"
                                : "rounded-md bg-[#EEF4FF] px-2 py-0.5 text-xs text-muted-foreground"
                            }
                          >
                            {b.status.toLowerCase()}
                          </span>
                        </td>
                        <td className="px-4 py-3"></td>
                      </tr>
                    )})}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-[#DCE8FF] bg-white p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{label}</p>
        <span className="text-muted-foreground">{icon}</span>
      </div>
      <p className="mt-2 text-3xl font-semibold tabular-nums">
        {value.toLocaleString()}
      </p>
    </div>
  );
}

function RoleBadge({ role }: { role: "USER" | "ADMIN" | "SUPER_ADMIN" }) {
  if (role === "SUPER_ADMIN") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-gradient-to-r from-[#5B8CFF] via-[#315CF6] to-[#1D4ED8] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-white">
        <Crown className="h-3 w-3" /> Super
      </span>
    );
  }
  if (role === "ADMIN") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-[#315CF6]/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-[#315CF6]">
        <Shield className="h-3 w-3" /> Admin
      </span>
    );
  }
  return (
    <span className="rounded-md bg-[#EEF4FF] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
      User
    </span>
  );
}

function auditMetadataValue(metadata: unknown, key: string) {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    return null;
  }
  const value = (metadata as Record<string, unknown>)[key];
  return typeof value === "string" ? value : null;
}
