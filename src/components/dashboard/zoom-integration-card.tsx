// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, Plug, ShieldCheck, Unplug, Video } from "lucide-react";
import { Button } from "@/components/ui/button";

type Props = {
  configured: boolean;
  connection:
    | {
        zoomEmail: string;
        canCreateMeetings: boolean;
        lastUsedAt: Date | null;
      }
    | null;
};

function formatLastUse(d: Date | null): string {
  if (!d) return "Never";
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function ZoomIntegrationCard({ configured, connection }: Props) {
  const router = useRouter();
  const params = useSearchParams();
  const [disconnecting, setDisconnecting] = useState(false);

  const banner = (() => {
    const flag = params.get("zoom");
    if (flag === "connected") {
      return {
        kind: "ok" as const,
        msg: "Zoom connected. Slotly can create Zoom links for event types that use Zoom as the location.",
      };
    }
    if (flag?.startsWith("error") || flag?.startsWith("exchange_failed")) {
      return {
        kind: "err" as const,
        msg: "Zoom connection failed. Please check Zoom OAuth settings and try again.",
      };
    }
    return null;
  })();

  async function disconnect() {
    if (
      !confirm(
        "Disconnect Zoom? Slotly will stop creating Zoom meetings automatically.",
      )
    ) {
      return;
    }
    setDisconnecting(true);
    const res = await fetch("/api/integrations/zoom/disconnect", {
      method: "POST",
    });
    setDisconnecting(false);
    if (res.ok) router.refresh();
  }

  return (
    <section className="space-y-4 rounded-lg border border-[#DCE8FF] bg-white p-5">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#EEF4FF]">
          <Video className="h-5 w-5 text-[#315CF6]" />
        </div>
        <div className="flex-1">
          <h2 className="text-base font-semibold">Zoom</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Create Zoom meeting links automatically when a confirmed booking
            uses Zoom as its event location.
          </p>
        </div>
      </div>

      {banner && (
        <div
          className={
            banner.kind === "ok"
              ? "rounded-md border border-[#315CF6]/30 bg-[#315CF6]/10 px-3 py-2 text-xs text-[#315CF6]"
              : "rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive"
          }
        >
          {banner.msg}
        </div>
      )}

      {!configured && (
        <div className="rounded-md border border-[#EA580C]/30 bg-[#FFF7ED] px-3 py-2">
          <div className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#EA580C]" />
            <p className="text-sm leading-6 text-[#9A3412]">
              Add <code>ZOOM_CLIENT_ID</code> and{" "}
              <code>ZOOM_CLIENT_SECRET</code> before connecting Zoom.
            </p>
          </div>
        </div>
      )}

      {connection ? (
        <div className="space-y-3">
          <div className="grid gap-2 rounded-md border border-[#DCE8FF] bg-[#EEF4FF]/70 px-3 py-2 text-sm sm:grid-cols-2">
            <div>
              <span className="text-xs uppercase tracking-wide text-muted-foreground">
                Account
              </span>
              <p className="truncate font-medium">{connection.zoomEmail}</p>
            </div>
            <div>
              <span className="text-xs uppercase tracking-wide text-muted-foreground">
                Last used
              </span>
              <p className="font-medium">{formatLastUse(connection.lastUsedAt)}</p>
            </div>
          </div>
          {!connection.canCreateMeetings && (
            <div className="rounded-md border border-[#EA580C]/30 bg-[#FFF7ED] px-3 py-2 text-xs leading-5 text-[#9A3412]">
              Reconnect Zoom to grant meeting creation access. Until then,
              manual Zoom links still work in event location details.
            </div>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            {!connection.canCreateMeetings && configured && (
              <Button asChild>
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- API route: needs a full-page request (OAuth redirect / download) */}
                <a href="/api/integrations/zoom/connect">
                  <Plug className="h-4 w-4" /> Reconnect
                </a>
              </Button>
            )}
            <Button variant="outline" onClick={disconnect} disabled={disconnecting}>
              {disconnecting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Disconnecting...
                </>
              ) : (
                <>
                  <Unplug className="h-4 w-4" /> Disconnect
                </>
              )}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 rounded-md border border-dashed border-[#AFC7FF] bg-[#EEF4FF]/60 px-3 py-3">
          <p className="text-sm text-muted-foreground">
            Not connected. Connect Zoom to generate unique meeting links for
            Zoom event types.
          </p>
          {configured ? (
            <Button asChild>
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- API route: needs a full-page request (OAuth redirect / download) */}
              <a href="/api/integrations/zoom/connect">
                <Plug className="h-4 w-4" /> Connect Zoom
              </a>
            </Button>
          ) : (
            <Button type="button" disabled>
              <Plug className="h-4 w-4" /> Connect Zoom
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
