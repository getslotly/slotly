// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, Loader2, Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { minutesToTime } from "@/lib/utils";

const TIME_OPTIONS = Array.from({ length: 48 }, (_, index) => {
  const value = minutesToTime(index * 30);
  return { label: formatTimeLabel(value), value };
});

const RECURRENCE_OPTIONS = [
  { label: "Does not repeat", value: "NONE" },
  { label: "Daily", value: "DAILY" },
  { label: "Weekly", value: "WEEKLY" },
  { label: "Monthly", value: "MONTHLY" },
] as const;

type RecurrenceFrequency = (typeof RECURRENCE_OPTIONS)[number]["value"];

const WEEKDAY_OPTIONS = [
  { label: "Sun", value: 0 },
  { label: "Mon", value: 1 },
  { label: "Tue", value: 2 },
  { label: "Wed", value: 3 },
  { label: "Thu", value: 4 },
  { label: "Fri", value: 5 },
  { label: "Sat", value: 6 },
] as const;

const DEFAULT_DAILY_WEEKDAYS: number[] = [];

type MemberOption = {
  user: {
    id: string;
    name: string | null;
    username: string;
  };
};

type TeamOption = {
  id: string;
  name: string;
  canAssignOthers: boolean;
  members: MemberOption[];
};

export function TeamCalendarEventForm({
  teamId,
  teams,
  members,
  myUserId,
  canAssignOthers,
}: {
  teamId?: string;
  teams?: TeamOption[];
  members?: MemberOption[];
  myUserId: string;
  canAssignOthers?: boolean;
}) {
  const router = useRouter();
  const teamOptions = teams ?? [
    {
      id: teamId ?? "",
      name: "Team calendar",
      canAssignOthers: canAssignOthers ?? false,
      members: members ?? [],
    },
  ];
  const [selectedTeamId, setSelectedTeamId] = useState(teamOptions[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endDate, setEndDate] = useState("");
  const [endTime, setEndTime] = useState("");
  const [recurrence, setRecurrence] = useState<RecurrenceFrequency>("NONE");
  const [recurrenceEndDate, setRecurrenceEndDate] = useState("");
  const [dailyWeekdays, setDailyWeekdays] = useState<number[]>(
    DEFAULT_DAILY_WEEKDAYS,
  );
  const [userId, setUserId] = useState(myUserId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const selectedTeam =
    teamOptions.find((team) => team.id === selectedTeamId) ?? teamOptions[0];
  const selectedTeamMembers = selectedTeam?.members ?? [];
  const selectedTeamCanAssignOthers = selectedTeam?.canAssignOthers ?? false;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    if (!selectedTeam?.id) {
      setError("Choose a team before adding an event.");
      return;
    }

    const start = buildLocalDateTime(startDate, startTime);
    const end = buildLocalDateTime(endDate, endTime);
    if (!start || !end || end <= start) {
      setError("End time must be after start time.");
      return;
    }
    if (recurrence === "DAILY" && dailyWeekdays.length === 0) {
      setError("Choose at least one day for daily recurring events.");
      return;
    }

    const occurrences: Array<{ start: Date; end: Date }> =
      recurrence === "NONE"
        ? []
        : buildOccurrences({
            start,
            end,
            frequency: recurrence,
            untilDate: recurrenceEndDate,
            weekdays: recurrence === "DAILY" ? dailyWeekdays : undefined,
          });
    if (recurrence !== "NONE" && !occurrences.length) {
      setError("Choose a recurrence end date after the first event.");
      return;
    }

    setSaving(true);
    const res = await fetch(`/api/teams/${selectedTeam.id}/calendar-events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        location: location || null,
        description: description || null,
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        occurrences:
          occurrences.length > 0
            ? occurrences.map((occurrence) => ({
            startTime: occurrence.start.toISOString(),
            endTime: occurrence.end.toISOString(),
              }))
            : undefined,
        userId,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);

    if (!res.ok) {
      setError(data.error ?? "Failed to add calendar event.");
      return;
    }

    setTitle("");
    setLocation("");
    setDescription("");
    setStartDate("");
    setStartTime("");
    setEndDate("");
    setEndTime("");
    setRecurrence("NONE");
    setRecurrenceEndDate("");
    setDailyWeekdays(DEFAULT_DAILY_WEEKDAYS);
    setUserId(myUserId);
    setSuccess(
      recurrence === "NONE"
        ? teams
          ? `Event added to ${selectedTeam.name}.`
          : "Event added to the team calendar."
        : `${data.count ?? occurrences.length} recurring events added to ${
            selectedTeam.name
          }.`,
    );
    router.refresh();
  }

  const occurrencePreview =
    recurrence === "NONE" || !startDate || !startTime || !endDate || !endTime
      ? []
      : buildOccurrences({
          start: buildLocalDateTime(startDate, startTime),
          end: buildLocalDateTime(endDate, endTime),
          frequency: recurrence,
          untilDate: recurrenceEndDate,
          weekdays: recurrence === "DAILY" ? dailyWeekdays : undefined,
        });
  const selectedDailyDayLabels = getSelectedWeekdayLabels(dailyWeekdays);

  return (
    <form
      onSubmit={submit}
      className="space-y-6 rounded-xl border border-[#BFD2FF] bg-white p-6 shadow-[0_18px_45px_-32px_rgba(49,92,246,0.45)] sm:p-7"
    >
      <div className="flex items-start gap-4">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-[#315CF6] text-white shadow-sm shadow-blue-900/20">
          <CalendarPlus className="h-6 w-6" />
        </span>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#315CF6]">
            Calendar
          </p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight text-slate-950">
            Add calendar event
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">
            Add internal work, classes, travel, or holds without creating a
            booking link.
          </p>
        </div>
      </div>

      {teams && teamOptions.length > 1 && (
        <div className="space-y-2">
          <Label>Team calendar</Label>
          <Select
            value={selectedTeamId}
            onValueChange={(value) => {
              const nextTeam = teamOptions.find((team) => team.id === value);
              setSelectedTeamId(value);
              setUserId(
                nextTeam?.members.some((member) => member.user.id === myUserId)
                  ? myUserId
                  : (nextTeam?.members[0]?.user.id ?? myUserId),
              );
            }}
          >
            <SelectTrigger className="h-11">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {teamOptions.map((team) => (
                <SelectItem key={team.id} value={team.id}>
                  {team.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="team-event-title">Title</Label>
        <Input
          id="team-event-title"
          className="h-11 text-base"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Board meeting, class, PTO..."
          required
        />
      </div>

      {selectedTeamCanAssignOthers && (
        <div className="space-y-2">
          <Label>Team member</Label>
          <Select value={userId} onValueChange={setUserId}>
            <SelectTrigger className="h-11">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {selectedTeamMembers.map((member) => (
                <SelectItem key={member.user.id} value={member.user.id}>
                  {member.user.name ?? `@${member.user.username}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="space-y-4 rounded-xl border border-[#DCE8FF] bg-[#F8FBFF] p-5">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white text-[#315CF6] shadow-sm shadow-blue-950/[0.03]">
            <Repeat className="h-4 w-4" />
          </span>
          <div>
            <Label className="text-base font-semibold text-slate-900">
              Recurring
            </Label>
            <p className="mt-1 text-sm leading-5 text-slate-500">
              Create repeated calendar events for ongoing classes, meetings, or
              blocked time.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label
              htmlFor="team-event-repeat"
              className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500"
            >
              Repeat
            </Label>
            <Select
              value={recurrence}
              onValueChange={(value) =>
                setRecurrence(value as RecurrenceFrequency)
              }
            >
              <SelectTrigger id="team-event-repeat" className="h-12 text-base">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RECURRENCE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {recurrence !== "NONE" && (
            <div className="space-y-2">
              <Label
                htmlFor="team-event-repeat-until"
                className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500"
              >
                Repeat until
              </Label>
              <Input
                id="team-event-repeat-until"
                className="h-12 text-base"
                min={startDate || undefined}
                type="date"
                value={recurrenceEndDate}
                onChange={(event) => setRecurrenceEndDate(event.target.value)}
                required
              />
            </div>
          )}
        </div>

        {recurrence === "DAILY" && (
          <div className="space-y-2">
            <Label className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
              Repeat on
            </Label>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
              {WEEKDAY_OPTIONS.map((day) => {
                const selected = dailyWeekdays.includes(day.value);
                return (
                  <button
                    key={day.value}
                    className={
                      selected
                        ? "h-11 rounded-lg border border-[#315CF6] bg-[#315CF6] text-sm font-semibold text-white shadow-sm shadow-blue-900/15"
                        : "h-11 rounded-lg border border-[#BFD2FF] bg-white text-sm font-semibold text-slate-600 transition-colors hover:bg-[#EEF4FF] hover:text-[#315CF6]"
                    }
                    onClick={() =>
                      setDailyWeekdays((current) =>
                        selected
                          ? current.filter((value) => value !== day.value)
                          : [...current, day.value].sort(),
                      )
                    }
                    type="button"
                  >
                    {day.label}
                  </button>
                );
              })}
            </div>
            <p className="text-xs leading-5 text-slate-500">
              {selectedDailyDayLabels
                ? `Selected: ${selectedDailyDayLabels}.`
                : "No days selected yet."}{" "}
              Select each day this daily event should appear.
            </p>
          </div>
        )}

        {recurrence !== "NONE" && (
          <p className="rounded-lg border border-[#315CF6]/20 bg-white px-3 py-2 text-sm text-slate-600">
            {occurrencePreview.length
              ? `${occurrencePreview.length} occurrence${
                  occurrencePreview.length === 1 ? "" : "s"
                } will be added${
                  recurrence === "DAILY" && selectedDailyDayLabels
                    ? ` on ${selectedDailyDayLabels}`
                    : ""
                }.`
              : "Choose dates and a repeat end date to preview occurrences."}
          </p>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <DateTimePicker
          label="Start"
          dateId="team-event-start-date"
          timeId="team-event-start-time"
          date={startDate}
          time={startTime}
          onDateChange={(value) => {
            setStartDate(value);
            if (!endDate) setEndDate(value);
          }}
          onTimeChange={setStartTime}
        />
        <DateTimePicker
          label="End"
          dateId="team-event-end-date"
          timeId="team-event-end-time"
          date={endDate}
          time={endTime}
          onDateChange={setEndDate}
          onTimeChange={setEndTime}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="team-event-location">Location</Label>
        <Input
          id="team-event-location"
          className="h-11 text-base"
          value={location}
          onChange={(event) => setLocation(event.target.value)}
          placeholder="Conference room, Zoom, offsite..."
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="team-event-notes">Notes</Label>
        <Textarea
          id="team-event-notes"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Optional details for the team"
        />
      </div>

      {success && (
        <p className="rounded-md border border-[#315CF6]/30 bg-[#315CF6]/10 px-3 py-2 text-sm text-[#315CF6]">
          {success}
        </p>
      )}
      {error && (
        <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <Button
        className="h-11 w-full sm:w-auto"
        type="submit"
        disabled={
          saving ||
          !title.trim() ||
          !startDate ||
          !startTime ||
          !endDate ||
          !endTime ||
          (recurrence !== "NONE" && !recurrenceEndDate) ||
          (recurrence === "DAILY" && dailyWeekdays.length === 0) ||
          !selectedTeam?.id
        }
      >
        {saving ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <CalendarPlus className="h-4 w-4" />
        )}
        Add to calendar
      </Button>
    </form>
  );
}

function DateTimePicker({
  label,
  dateId,
  timeId,
  date,
  time,
  onDateChange,
  onTimeChange,
}: {
  label: string;
  dateId: string;
  timeId: string;
  date: string;
  time: string;
  onDateChange: (value: string) => void;
  onTimeChange: (value: string) => void;
}) {
  return (
    <div className="space-y-4 rounded-xl border border-[#DCE8FF] bg-[#F8FBFF] p-5">
      <Label className="text-base font-semibold text-slate-900">{label}</Label>
      <div className="grid gap-4">
        <div className="space-y-2">
          <Label htmlFor={dateId} className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
            Date
          </Label>
          <Input
            id={dateId}
            className="h-12 text-base"
            type="date"
            value={date}
            onChange={(event) => onDateChange(event.target.value)}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={timeId} className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
            Time
          </Label>
          <Select value={time} onValueChange={onTimeChange} required>
            <SelectTrigger id={timeId} className="h-12 text-base">
              <SelectValue placeholder="Time" />
            </SelectTrigger>
            <SelectContent>
              {TIME_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  );
}

function buildLocalDateTime(date: string, time: string) {
  if (!date || !time) return null;
  const value = new Date(`${date}T${time}:00`);
  return Number.isNaN(value.getTime()) ? null : value;
}

function getSelectedWeekdayLabels(values: number[]) {
  return WEEKDAY_OPTIONS.filter((day) => values.includes(day.value))
    .map((day) => day.label)
    .join(", ");
}

function buildOccurrences({
  start,
  end,
  frequency,
  untilDate,
  weekdays,
}: {
  start: Date | null;
  end: Date | null;
  frequency: Exclude<RecurrenceFrequency, "NONE">;
  untilDate: string;
  weekdays?: number[];
}) {
  if (!start || !end || !untilDate || end <= start) return [];

  const until = new Date(`${untilDate}T23:59:59`);
  if (Number.isNaN(until.getTime()) || until < start) return [];

  const occurrences: Array<{ start: Date; end: Date }> = [];
  const duration = end.getTime() - start.getTime();
  let cursor = new Date(start);

  while (cursor <= until && occurrences.length < 52) {
    if (frequency !== "DAILY" || weekdays?.includes(cursor.getDay())) {
      const occurrenceStart = new Date(cursor);
      occurrences.push({
        start: occurrenceStart,
        end: new Date(occurrenceStart.getTime() + duration),
      });
    }
    cursor = addRecurrenceStep(cursor, frequency);
  }

  return occurrences;
}

function addRecurrenceStep(date: Date, frequency: Exclude<RecurrenceFrequency, "NONE">) {
  const next = new Date(date);
  if (frequency === "DAILY") next.setDate(next.getDate() + 1);
  if (frequency === "WEEKLY") next.setDate(next.getDate() + 7);
  if (frequency === "MONTHLY") next.setMonth(next.getMonth() + 1);
  return next;
}

function formatTimeLabel(value: string) {
  const [hourText, minute] = value.split(":");
  const hour = Number(hourText);
  const period = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 || 12;
  return `${displayHour}:${minute} ${period}`;
}
