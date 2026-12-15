// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { DeleteTeamCalendarEventButton } from "@/components/dashboard/delete-team-calendar-event-button";

type CalendarMeeting = {
  guestName: string;
  endTime?: string;
  hostName?: string;
  deleteUrl?: string;
  metaLabel?: string;
  startTime: string;
  status?: "upcoming" | "past" | "cancelled";
  title: string;
  type?: "booking" | "event";
};

type MonthlyCalendarProps = {
  description?: string;
  emptyText?: string;
  meetings: CalendarMeeting[];
  timeZone?: string;
  title?: string;
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function dateKey(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function sameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function MonthlyCalendar({
  description,
  emptyText = "No meetings scheduled.",
  meetings,
  timeZone,
  title,
}: MonthlyCalendarProps) {
  const today = useMemo(() => new Date(), []);
  const [selected, setSelected] = useState(today);
  const [visibleMonth, setVisibleMonth] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1),
  );

  const monthLabel = visibleMonth.toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });

  const meetingsByDay = useMemo(() => {
    return meetings.reduce<Record<string, CalendarMeeting[]>>((acc, meeting) => {
      const key = timeZone
        ? dateKeyInTimeZone(new Date(meeting.startTime), timeZone)
        : dateKey(new Date(meeting.startTime));
      acc[key] = [...(acc[key] ?? []), meeting];
      return acc;
    }, {});
  }, [meetings, timeZone]);

  const days = useMemo(() => {
    const first = new Date(
      visibleMonth.getFullYear(),
      visibleMonth.getMonth(),
      1,
    );
    const totalDays = new Date(
      visibleMonth.getFullYear(),
      visibleMonth.getMonth() + 1,
      0,
    ).getDate();
    const leadingBlanks = first.getDay();

    return [
      ...Array.from({ length: leadingBlanks }, () => null),
      ...Array.from({ length: totalDays }, (_, index) => {
        return new Date(
          visibleMonth.getFullYear(),
          visibleMonth.getMonth(),
          index + 1,
        );
      }),
    ];
  }, [visibleMonth]);

  const selectedMeetings = meetingsByDay[dateKey(selected)] ?? [];

  function moveMonth(offset: number) {
    setVisibleMonth((current) => {
      const next = new Date(current.getFullYear(), current.getMonth() + offset, 1);
      setSelected(next);
      return next;
    });
  }

  function jumpToToday() {
    setVisibleMonth(new Date(today.getFullYear(), today.getMonth(), 1));
    setSelected(today);
  }

  return (
    <section className="rounded-lg border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#315CF6]">
            Calendar
          </p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight">
            {title ?? monthLabel}
          </h2>
          {title ? (
            <p className="mt-1 text-sm font-medium text-slate-700">
              {monthLabel}
            </p>
          ) : null}
          {description ? (
            <p className="mt-1 text-sm leading-5 text-slate-500">
              {description}
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <button
            aria-label="Previous month"
            className="grid h-9 w-9 place-items-center rounded-md border border-[#DCE8FF] bg-white text-slate-600 transition-colors hover:border-[#315CF6]/40 hover:bg-[#EEF4FF] hover:text-[#315CF6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#315CF6] focus-visible:ring-offset-1"
            onClick={() => moveMonth(-1)}
            type="button"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            className="h-9 rounded-md border border-[#DCE8FF] bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-[#315CF6]/40 hover:bg-[#EEF4FF] hover:text-[#315CF6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#315CF6] focus-visible:ring-offset-1"
            onClick={jumpToToday}
            type="button"
          >
            Today
          </button>
          <button
            aria-label="Next month"
            className="grid h-9 w-9 place-items-center rounded-md border border-[#DCE8FF] bg-white text-slate-600 transition-colors hover:border-[#315CF6]/40 hover:bg-[#EEF4FF] hover:text-[#315CF6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#315CF6] focus-visible:ring-offset-1"
            onClick={() => moveMonth(1)}
            type="button"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <span className="hidden h-9 w-9 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6] sm:grid">
            <CalendarDays className="h-4 w-4" />
          </span>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-slate-500">
        {WEEKDAYS.map((day) => (
          <div key={day} className="py-1">
            {day}
          </div>
        ))}
      </div>

      <div className="mt-1 grid grid-cols-7 gap-1">
        {days.map((day, index) => {
          if (!day) {
            return <div key={`blank-${index}`} className="aspect-square" />;
          }

          const key = dateKey(day);
          const isToday = sameDay(day, today);
          const isSelected = sameDay(day, selected);
          const hasMeetings = (meetingsByDay[key]?.length ?? 0) > 0;

          return (
            <button
              aria-label={`Select ${day.toLocaleDateString(undefined, {
                month: "long",
                day: "numeric",
              })}`}
              aria-pressed={isSelected}
              className={cn(
                "relative flex aspect-square min-h-10 items-center justify-center rounded-md text-sm font-medium transition-colors",
                "hover:bg-[#EEF4FF] hover:text-[#315CF6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#315CF6] focus-visible:ring-offset-1",
                isToday && "ring-1 ring-[#315CF6]",
                isSelected
                  ? "bg-[#315CF6] text-white hover:bg-[#315CF6] hover:text-white"
                  : "text-slate-700",
              )}
              key={key}
              onClick={() => setSelected(day)}
              type="button"
            >
              {day.getDate()}
              {hasMeetings ? (
                <span
                  className={cn(
                    "absolute bottom-1.5 h-1.5 w-1.5 rounded-full",
                    isSelected ? "bg-white" : "bg-[#315CF6]",
                  )}
                />
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="mt-5 rounded-md border border-[#DCE8FF] bg-[#F8FBFF] p-3">
        <p className="text-sm font-medium text-slate-900">
          {selected.toLocaleDateString(undefined, {
            weekday: "long",
            month: "long",
            day: "numeric",
          })}
        </p>
        {selectedMeetings.length === 0 ? (
          <p className="mt-1 text-xs text-slate-500">{emptyText}</p>
        ) : (
          <div className="mt-2 space-y-2">
            {selectedMeetings.slice(0, 4).map((meeting) => (
              <div key={`${meeting.startTime}-${meeting.title}-${meeting.guestName}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-slate-800">
                      {meeting.title}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {formatTimeRange(
                        meeting.startTime,
                        meeting.endTime,
                        timeZone,
                      )}{" "}
                      {meeting.metaLabel ??
                        `${meeting.type === "event" ? "for" : "with"} ${meeting.guestName}`}
                      {meeting.hostName ? ` · ${meeting.hostName}` : ""}
                    </p>
                    {meeting.type === "event" ? (
                      <p className="mt-1 inline-flex max-w-full items-center rounded-full bg-[#EEF4FF] px-2 py-0.5 text-[10px] font-semibold text-[#315CF6]">
                        <span className="shrink-0">Owner:</span>
                        <span className="ml-1 truncate">{meeting.guestName}</span>
                      </p>
                    ) : null}
                  </div>
                  {meeting.status || meeting.deleteUrl ? (
                    <div className="flex shrink-0 items-center gap-1.5">
                      {meeting.status ? (
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[10px] font-medium capitalize",
                            meeting.status === "upcoming" &&
                              "bg-[#EEF4FF] text-[#315CF6]",
                            meeting.status === "past" &&
                              "bg-slate-100 text-slate-500",
                            meeting.status === "cancelled" &&
                              "bg-red-50 text-red-600",
                          )}
                        >
                          {meeting.status}
                        </span>
                      ) : null}
                      {meeting.deleteUrl ? (
                        <DeleteTeamCalendarEventButton
                          endpoint={meeting.deleteUrl}
                        />
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
            ))}
            {selectedMeetings.length > 4 ? (
              <p className="text-[11px] font-medium text-[#315CF6]">
                +{selectedMeetings.length - 4} more
              </p>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}

function dateKeyInTimeZone(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    day: "2-digit",
    month: "2-digit",
    timeZone,
    year: "numeric",
  }).formatToParts(date);
  const value = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

function formatTimeRange(startTime: string, endTime?: string, timeZone?: string) {
  const start = new Date(startTime).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  });
  if (!endTime) return start;
  const end = new Date(endTime).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  });
  return `${start}-${end}`;
}
