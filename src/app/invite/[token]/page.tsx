// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Clock,
  Crown,
  Shield,
  UserPlus,
  Users,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getSessionUser, requireUser } from "@/lib/auth";
import { normalizeEmail } from "@/lib/invites";
import { Button } from "@/components/ui/button";
import { SlotlyWordmark } from "@/components/brand/slotly-wordmark";
import { AcceptInviteButton } from "@/components/invite/accept-button";

export const dynamic = "force-dynamic";

export const metadata = { title: "Team invite" };

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  const invite = await prisma.teamInvite.findUnique({
    where: { token },
    include: {
      team: { select: { id: true, name: true } },
      inviter: { select: { name: true, username: true, image: true } },
    },
  });

  return (
    <div className="relative min-h-screen overflow-hidden bg-white text-slate-900">
      <div className="gradient-mesh pointer-events-none absolute inset-0 opacity-40" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-white/50 to-white" />

      <div className="relative mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-2 text-sm font-semibold tracking-tight"
        >
          <SlotlyWordmark markClassName="h-6" />
        </Link>

        {!invite ? (
          <InviteError
            title="Invite not found"
            body="This link is invalid or has been revoked. Ask the team owner to send a new one."
          />
        ) : invite.acceptedAt ? (
          <InviteError
            title="Already used"
            body="This invite was already accepted. If you're a team member, you'll find the team in your dashboard."
            cta={{ label: "Go to dashboard", href: "/dashboard/teams" }}
          />
        ) : invite.expiresAt.getTime() < Date.now() ? (
          <InviteError
            title="Invite expired"
            body="This invite link is older than 14 days. Ask the team owner to resend it."
          />
        ) : (
          <InviteActive
            token={token}
            email={invite.email}
            teamId={invite.team.id}
            teamName={invite.team.name}
            role={invite.role as "ADMIN" | "MEMBER"}
            inviterName={invite.inviter.name ?? invite.inviter.username}
            expiresAt={invite.expiresAt}
          />
        )}
      </div>
    </div>
  );
}

async function InviteActive({
  token,
  email,
  teamId,
  teamName,
  role,
  inviterName,
  expiresAt,
}: {
  token: string;
  email: string;
  teamId: string;
  teamName: string;
  role: "ADMIN" | "MEMBER";
  inviterName: string;
  expiresAt: Date;
}) {
  const authUser = await getSessionUser();
  const inviteEmailNorm = normalizeEmail(email);

  if (!authUser) {
    return (
      <Card>
        <Eyebrow>
          <UserPlus className="h-3.5 w-3.5" /> Team invite
        </Eyebrow>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight">
          {inviterName} invited you to {teamName}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Sign in or create an account with{" "}
          <span className="font-medium text-slate-900">
            {email}
          </span>{" "}
          to join as{" "}
          <RoleBadge role={role} />
          .
        </p>

        <div className="mt-6 space-y-2">
          <Button
            asChild
            className="w-full bg-[#315CF6] hover:bg-[#2563EB]"
          >
            <Link
              href={`/login?mode=signup&next=${encodeURIComponent(`/invite/${token}`)}&email=${encodeURIComponent(email)}`}
            >
              Create account
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <Button asChild variant="outline" className="w-full">
            <Link
              href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`}
            >
              I already have an account
            </Link>
          </Button>
        </div>

        <ExpiryNote expiresAt={expiresAt} />
      </Card>
    );
  }

  // Logged in. Get full user record to compare email.
  const me = await requireUser();

  if (normalizeEmail(me.email) !== inviteEmailNorm) {
    return (
      <Card>
        <Eyebrow>
          <AlertCircle className="h-3.5 w-3.5" /> Wrong account
        </Eyebrow>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight">
          This invite is for a different email
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          The invite was sent to{" "}
          <span className="font-medium text-slate-900">
            {email}
          </span>{" "}
          but you're signed in as{" "}
          <span className="font-medium text-slate-900">
            {me.email}
          </span>
          . Sign out and back in with the right address, or ask the team owner
          to send a new invite.
        </p>
        <div className="mt-6">
          <Button asChild variant="outline" className="w-full">
            <Link href="/dashboard">Back to dashboard</Link>
          </Button>
        </div>
      </Card>
    );
  }

  // Logged in with correct email — show accept button. Or auto-accept if already a member.
  // Pre-check: if already a member, redirect to team detail.
  const existing = await prisma.teamMembership.findFirst({
    where: { userId: me.id, teamId, active: true },
  });
  if (existing) {
    redirect(`/dashboard/teams/${existing.teamId}`);
  }

  return (
    <Card>
      <Eyebrow>
        <UserPlus className="h-3.5 w-3.5" /> Team invite
      </Eyebrow>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight">
        Join {teamName}?
      </h1>
      <p className="mt-2 text-sm text-slate-600">
        {inviterName} invited you to join as{" "}
        <RoleBadge role={role} />.
      </p>
      <div className="mt-6">
        <AcceptInviteButton token={token} />
      </div>
      <ExpiryNote expiresAt={expiresAt} />
    </Card>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="w-full rounded-2xl border border-slate-200 bg-white/90 p-8 shadow-[0_30px_60px_-30px_rgba(15,23,42,0.25)] backdrop-blur-xl">
      {children}
    </div>
  );
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-900/10 bg-white px-3 py-1 text-xs font-medium uppercase tracking-wider text-slate-600 shadow-sm">
      {children}
    </span>
  );
}

function RoleBadge({ role }: { role: "ADMIN" | "MEMBER" }) {
  if (role === "ADMIN") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-[#315CF6]/10 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-[#315CF6]">
        <Shield className="h-3 w-3" /> Admin
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-slate-700">
      <Users className="h-3 w-3" /> Member
    </span>
  );
}

function ExpiryNote({ expiresAt }: { expiresAt: Date }) {
  const daysLeft = Math.max(
    1,
    Math.ceil((expiresAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24)),
  );
  return (
    <p className="mt-4 inline-flex items-center gap-1.5 text-xs text-slate-500">
      <Clock className="h-3 w-3" />
      Expires in {daysLeft} day{daysLeft !== 1 ? "s" : ""}
    </p>
  );
}

function InviteError({
  title,
  body,
  cta,
}: {
  title: string;
  body: string;
  cta?: { label: string; href: string };
}) {
  return (
    <Card>
      <Eyebrow>
        <AlertCircle className="h-3.5 w-3.5" /> Heads up
      </Eyebrow>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm text-slate-600">{body}</p>
      <div className="mt-6">
        <Button asChild variant="outline" className="w-full">
          <Link href={cta?.href ?? "/"}>{cta?.label ?? "Back home"}</Link>
        </Button>
      </div>
    </Card>
  );
}
