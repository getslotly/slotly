// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { Check, Copy, Download, QrCode, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function EventTypeShareActions({
  title,
  bookingUrl,
  embedUrl,
  compact = false,
}: {
  title: string;
  bookingUrl: string;
  embedUrl: string;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState<"link" | "embed" | null>(null);

  async function copy(value: string, type: "link" | "embed") {
    await navigator.clipboard?.writeText(value);
    setCopied(type);
    window.setTimeout(() => setCopied(null), 1600);
  }

  async function share() {
    if (navigator.share) {
      await navigator.share({
        title,
        text: `Book ${title} on Slotly`,
        url: bookingUrl,
      });
      return;
    }
    await copy(bookingUrl, "link");
  }

  const embedCode = `<iframe src="${embedUrl}" title="Slotly booking: ${escapeAttribute(
    title,
  )}" width="100%" height="760" style="border:0;border-radius:16px;overflow:hidden;" loading="lazy"></iframe>`;
  // QR codes are drawn in the browser, so the booking link is never sent to a third-party service.
  async function downloadQr() {
    const QRCode = (await import("qrcode")).default;
    const dataUrl = await QRCode.toDataURL(bookingUrl, { width: 640, margin: 2 });
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = `${slugify(title)}-slotly-qr.png`;
    link.click();
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        size="sm"
        variant="outline"
        className={compact ? "h-7 gap-1.5 text-xs" : "gap-2"}
        onClick={() => copy(bookingUrl, "link")}
      >
        {copied === "link" ? (
          <Check className="h-3.5 w-3.5" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
        {copied === "link" ? "Copied" : "Copy link"}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className={compact ? "h-7 gap-1.5 text-xs" : "gap-2"}
        onClick={share}
      >
        <Share2 className="h-3.5 w-3.5" />
        Share
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className={compact ? "h-7 gap-1.5 text-xs" : "gap-2"}
        onClick={() => copy(embedCode, "embed")}
      >
        {copied === "embed" ? (
          <Check className="h-3.5 w-3.5" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
        {copied === "embed" ? "Copied" : "Embed"}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className={compact ? "h-7 gap-1.5 text-xs" : "gap-2"}
        onClick={() => void downloadQr()}
      >
        {compact ? (
          <QrCode className="h-3.5 w-3.5" />
        ) : (
          <Download className="h-3.5 w-3.5" />
        )}
        QR
      </Button>
    </div>
  );
}

function escapeAttribute(value: string) {
  return value.replace(/"/g, "&quot;");
}

function slugify(value: string) {
  return (
    value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)+/g, "") || "event-type"
  );
}
