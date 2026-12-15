// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import { Plus, ExternalLink, Clock, DollarSign, MapPin, Phone, Search, ShieldCheck, Video } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DuplicateEventTypeButton } from "@/components/dashboard/duplicate-event-type-button";
import { EventTypeStatusToggle } from "@/components/dashboard/event-type-status-toggle";
import { EventTypeShareActions } from "@/components/dashboard/event-type-share-actions";
import { bookingLink, displayBookingPath, embedLink } from "@/lib/urls";

type EventTypeStatusFilter = "all" | "active" | "paused";

export default async function EventTypesPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string; status?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const query = (params?.q ?? "").trim();
  const normalizedQuery = query.toLowerCase();
  const status = normalizeStatus(params?.status);
  const eventTypes = await prisma.eventType.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
  });
  const filteredEventTypes = eventTypes.filter((eventType) => {
    const matchesStatus =
      status === "all" ||
      (status === "active" && eventType.active) ||
      (status === "paused" && !eventType.active);
    if (!matchesStatus) return false;
    if (!normalizedQuery) return true;

    return [
      eventType.title,
      eventType.slug,
      eventType.description,
      eventType.locationType,
      displayBookingPath(user.username, eventType.slug),
    ]
      .filter((value): value is string => Boolean(value))
      .some((value) => value.toLowerCase().includes(normalizedQuery));
  });

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Event Types</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Booking links you can share with anyone.
          </p>
        </div>
        <Button asChild>
          <Link href="/dashboard/event-types/new">
            <Plus className="h-4 w-4" />
            New event type
          </Link>
        </Button>
      </div>

      {eventTypes.length > 0 ? (
        <form className="rounded-lg border border-[#DCE8FF] bg-white/90 p-4 shadow-sm shadow-blue-950/[0.03]">
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_180px_auto]">
            <label className="relative block">
              <span className="sr-only">Search event types</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                name="q"
                defaultValue={query}
                placeholder="Search by title, link, location, or notes"
                className="pl-9"
              />
            </label>
            <label className="block">
              <span className="sr-only">Filter event type status</span>
              <select
                name="status"
                defaultValue={status}
                className="flex h-9 w-full rounded-md border border-[#DCE8FF] bg-white px-3 py-1 text-sm shadow-sm shadow-blue-950/[0.02] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#315CF6] focus-visible:ring-offset-1"
              >
                <option value="all">All statuses</option>
                <option value="active">Active only</option>
                <option value="paused">Paused only</option>
              </select>
            </label>
            <div className="flex gap-2">
              <Button type="submit" size="sm" className="h-9">
                <Search className="h-4 w-4" />
                Filter
              </Button>
              {(query || status !== "all") && (
                <Button asChild type="button" size="sm" variant="outline" className="h-9">
                  <Link href="/dashboard/event-types">Clear</Link>
                </Button>
              )}
            </div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Showing {filteredEventTypes.length} of {eventTypes.length} event types.
          </p>
        </form>
      ) : null}

      {eventTypes.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#AFC7FF] bg-white/80 p-12 text-center">
          <h3 className="text-sm font-medium">No event types yet</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Create your first one to start receiving bookings.
          </p>
          <Button asChild className="mt-4" size="sm">
            <Link href="/dashboard/event-types/new">
              <Plus className="h-4 w-4" />
              Create event type
            </Link>
          </Button>
        </div>
      ) : filteredEventTypes.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#AFC7FF] bg-white/80 p-12 text-center">
          <h3 className="text-sm font-medium">No matching event types</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Try another search term or clear the status filter.
          </p>
          <Button asChild className="mt-4" size="sm" variant="outline">
            <Link href="/dashboard/event-types">Clear filters</Link>
          </Button>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filteredEventTypes.map((et) => (
            <div
              key={et.id}
              className="group rounded-lg border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03] transition-colors hover:border-[#315CF6]/35 hover:bg-[#F8FBFF]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/dashboard/event-types/${et.id}`}
                    className="block truncate text-sm font-medium hover:underline"
                  >
                    {et.title}
                  </Link>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {displayBookingPath(user.username, et.slug)}
                  </p>
                </div>
              </div>
              <div className="mt-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" /> {et.duration} min
                  </span>
                  {et.locationType !== "NONE" && (
                    <span className="inline-flex items-center gap-1">
                      {et.locationType === "PHONE" ? (
                        <Phone className="h-3 w-3" />
                      ) : et.locationType === "GOOGLE_MEET" ||
                        et.locationType === "ZOOM" ? (
                        <Video className="h-3 w-3" />
                      ) : (
                        <MapPin className="h-3 w-3" />
                      )}
                      {formatLocationType(et.locationType)}
                    </span>
                  )}
                  {!et.active && (
                    <span className="text-destructive">Disabled</span>
                  )}
                  {et.collectPayment && et.paymentAmountCents ? (
                    <span className="inline-flex items-center gap-1 text-[#315CF6]">
                      <DollarSign className="h-3 w-3" />
                      {formatPrice(et.paymentAmountCents, et.paymentCurrency)}
                    </span>
                  ) : null}
                  {et.requiresApproval ? (
                    <span className="inline-flex items-center gap-1 text-[#315CF6]">
                      <ShieldCheck className="h-3 w-3" />
                      Approval
                    </span>
                  ) : null}
                  {et.managedTemplateId ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF4FF] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#315CF6]">
                      <ShieldCheck className="h-3 w-3" />
                      Managed
                    </span>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <EventTypeShareActions
                    compact
                    title={et.title}
                    bookingUrl={bookingLink(user.username, et.slug)}
                    embedUrl={embedLink(user.username, et.slug)}
                  />
                  <EventTypeStatusToggle
                    compact
                    id={et.id}
                    title={et.title}
                    active={et.active}
                  />
                  <DuplicateEventTypeButton id={et.id} title={et.title} />
                  <Button
                    asChild
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1.5 text-xs"
                  >
                    <Link
                      href={bookingLink(user.username, et.slug)}
                      target="_blank"
                      rel="noopener"
                    >
                      Preview
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function normalizeStatus(value: string | undefined): EventTypeStatusFilter {
  if (value === "active" || value === "paused") return value;
  return "all";
}

function formatPrice(amountCents: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
    maximumFractionDigits: amountCents % 100 === 0 ? 0 : 2,
  }).format(amountCents / 100);
}

function formatLocationType(type: string) {
  if (type === "GOOGLE_MEET") return "Google Meet";
  if (type === "ZOOM") return "Zoom";
  if (type === "PHONE") return "Phone";
  if (type === "CUSTOM") return "Custom";
  return "No location";
}
