// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Crown, Loader2, Mail, Plus, UserMinus, UsersRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

type Member = {
  id: string;
  role: "OWNER" | "ADMIN" | "MEMBER";
  active: boolean;
  schedulingEnabled: boolean;
  bookingWeight: number;
  user: {
    id: string;
    name: string | null;
    username: string;
    email: string;
    image: string | null;
  };
};

export function TeamMembersPanel({
  teamId,
  initialMembers,
  myUserId,
  myRole,
  seatLimit,
  seatsAvailable,
}: {
  teamId: string;
  initialMembers: Member[];
  myUserId: string;
  myRole: "OWNER" | "ADMIN" | "MEMBER";
  seatLimit?: string;
  seatsAvailable?: number | null;
}) {
  const router = useRouter();
  const [members, setMembers] = useState<Member[]>(initialMembers);
  const [person, setPerson] = useState("");
  const [role, setRole] = useState<"ADMIN" | "MEMBER">("MEMBER");
  const [adding, setAdding] = useState(false);
  const [savingMemberId, setSavingMemberId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const canManage = myRole === "OWNER" || myRole === "ADMIN";
  const canManageRoles = myRole === "OWNER";

  async function addPerson(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setAdding(true);
    const identifier = person.trim().toLowerCase();
    const isEmail = identifier.includes("@");
    let res = await fetch(`/api/teams/${teamId}/members`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier, role }),
    });

    let data = await res.json();
    if (!res.ok && isEmail && res.status === 404) {
      res = await fetch(`/api/teams/${teamId}/invites`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: identifier, role }),
      });
      data = await res.json();
      setAdding(false);
      if (!res.ok) {
        setError(data.error ?? "Failed to send invite.");
        return;
      }
      setSuccess(`Invite sent to ${identifier}.`);
      setPerson("");
      setRole("MEMBER");
      router.refresh();
      return;
    }

    setAdding(false);
    if (!res.ok) {
      setError(data.error ?? "Failed to add member.");
      return;
    }
    // Existing Slotly users are invited, never added directly: they join when they accept.
    const invitedName = data.user?.name ?? data.user?.username ?? identifier;
    setSuccess(
      data.alreadyPending
        ? `${invitedName} already has a pending invite.`
        : `Invite sent to ${invitedName}. They'll join once they accept.`,
    );
    setPerson("");
    setRole("MEMBER");
    router.refresh();
  }

  async function removeMember(userId: string) {
    if (!confirm("Remove this member from the team?")) return;
    const res = await fetch(
      `/api/teams/${teamId}/members?userId=${encodeURIComponent(userId)}`,
      { method: "DELETE" },
    );
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Failed to remove member.");
      return;
    }
    setMembers((m) => m.filter((x) => x.user.id !== userId));
    router.refresh();
  }

  async function updateScheduling(
    member: Member,
    patch: Partial<
      Pick<Member, "role" | "active" | "schedulingEnabled" | "bookingWeight">
    >,
  ) {
    setError(null);
    setSuccess(null);
    setSavingMemberId(member.id);
    const res = await fetch(`/api/teams/${teamId}/members`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: member.user.id, ...patch }),
    });
    setSavingMemberId(null);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error ?? "Failed to update member settings.");
      return;
    }
    setMembers((items) =>
      items.map((item) => (item.id === member.id ? data.membership : item)),
    );
    setSuccess(
      patch.active === false
        ? "Member deactivated."
        : patch.active === true
          ? "Member reactivated."
          : patch.role === "OWNER"
            ? "Ownership transferred."
            : patch.role
              ? "Member role updated."
              : "Scheduling settings updated.",
    );
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {canManage && (
        <form
          onSubmit={addPerson}
          className="space-y-4 rounded-lg border border-[#DCE8FF] bg-white p-5"
        >
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
              <UsersRound className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Add people to this team
              </p>
              <p className="mt-1 text-sm leading-6 text-slate-600">
                Enter a Slotly handle or email. Existing users are added right
                away; new users receive an invite link.
                {seatLimit
                  ? ` This team can reserve ${seatLimit} seat${seatLimit === "1" ? "" : "s"}${
                      seatsAvailable === null
                        ? "."
                        : `, with ${seatsAvailable} open right now.`
                    }`
                  : ""}
              </p>
            </div>
          </div>
          <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-end">
            <div className="min-w-0 flex-1 space-y-1.5 sm:min-w-[14rem]">
              <Label htmlFor="member-person">Email or Slotly handle</Label>
              <Input
                id="member-person"
                value={person}
                onChange={(e) => setPerson(e.target.value)}
                placeholder="jane@example.com or jane-doe"
                required
              />
            </div>
            <div className="w-full space-y-1.5 sm:w-32">
              <Label>Role</Label>
              <Select
                value={role}
                onValueChange={(v) => setRole(v as "ADMIN" | "MEMBER")}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="MEMBER">Member</SelectItem>
                  <SelectItem value="ADMIN">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button className="w-full sm:w-auto" type="submit" disabled={adding || !person.trim()}>
              {adding ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : person.includes("@") ? (
                <Mail className="h-4 w-4" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Add or invite
            </Button>
          </div>
          {success && (
            <p className="flex items-center gap-2 rounded-md border border-[#315CF6]/30 bg-[#315CF6]/10 px-3 py-2 text-sm text-[#315CF6]">
              <CheckCircle2 className="h-4 w-4" />
              {success}
            </p>
          )}
          {error && (
            <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}
        </form>
      )}

      <div className="overflow-x-auto rounded-lg border border-[#DCE8FF]">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-[#EEF4FF]/70 text-left text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-medium">Member</th>
              <th className="px-4 py-2.5 font-medium">Role</th>
              <th className="px-4 py-2.5 font-medium">Access</th>
              <th className="px-4 py-2.5 font-medium">Scheduling</th>
              <th className="px-4 py-2.5 font-medium">Weight</th>
              <th className="px-4 py-2.5 text-right font-medium"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DCE8FF]">
            {members.map((m) => (
              <tr key={m.id} className={!m.active ? "bg-slate-50/70" : undefined}>
                <td className="px-4 py-3">
                  <div className="font-medium">
                    {m.user.name ?? m.user.username}
                    {m.user.id === myUserId && (
                      <span className="ml-2 text-xs text-muted-foreground">
                        (you)
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    @{m.user.username} · {m.user.email}
                  </div>
                  {!m.active && (
                    <div className="mt-1 text-xs font-medium text-amber-700">
                      Deactivated
                    </div>
                  )}
                </td>
                <td className="px-4 py-3">
                  {m.role === "OWNER" ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-gradient-to-r from-[#315CF6] to-[#1D4ED8] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-white">
                      <Crown className="h-3 w-3" />
                      Owner
                    </span>
                  ) : canManageRoles ? (
                    <Select
                      value={m.role}
                      disabled={!m.active || savingMemberId === m.id}
                      onValueChange={(value) =>
                        updateScheduling(m, {
                          role: value as "OWNER" | "ADMIN" | "MEMBER",
                        })
                      }
                    >
                      <SelectTrigger className="h-8 w-32">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="OWNER">Owner</SelectItem>
                        <SelectItem value="MEMBER">Member</SelectItem>
                        <SelectItem value="ADMIN">Admin</SelectItem>
                      </SelectContent>
                    </Select>
                  ) : m.role === "ADMIN" ? (
                    <span className="rounded-md bg-[#315CF6]/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-[#315CF6]">
                      Admin
                    </span>
                  ) : (
                    <span className="rounded-md bg-[#EEF4FF] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                      Member
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Switch
                      checked={m.active}
                      disabled={
                        !canManage ||
                        m.role === "OWNER" ||
                        savingMemberId === m.id
                      }
                      onCheckedChange={(checked) =>
                        updateScheduling(m, { active: checked })
                      }
                    />
                    <span className="text-xs text-muted-foreground">
                      {m.active ? "Active" : "Paused"}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Switch
                      checked={m.schedulingEnabled}
                      disabled={!canManage || !m.active || savingMemberId === m.id}
                      onCheckedChange={(checked) =>
                        updateScheduling(m, { schedulingEnabled: checked })
                      }
                    />
                    <span className="text-xs text-muted-foreground">
                      {m.schedulingEnabled ? "Eligible" : "Skipped"}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <Select
                    value={String(m.bookingWeight)}
                    disabled={
                      !canManage ||
                      !m.active ||
                      !m.schedulingEnabled ||
                      savingMemberId === m.id
                    }
                    onValueChange={(value) =>
                      updateScheduling(m, { bookingWeight: Number(value) })
                    }
                  >
                    <SelectTrigger className="h-8 w-24">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: 10 }, (_, index) => index + 1).map(
                        (weight) => (
                          <SelectItem key={weight} value={String(weight)}>
                            {weight}x
                          </SelectItem>
                        ),
                      )}
                    </SelectContent>
                  </Select>
                </td>
                <td className="px-4 py-3 text-right">
                  {canManage && m.role !== "OWNER" && m.user.id !== myUserId && (
                    <button
                      onClick={() => removeMember(m.user.id)}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      title="Remove from team"
                    >
                      <UserMinus className="h-3 w-3" />
                      Remove
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
