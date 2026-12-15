// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";

export function EmbedCodeButton({ embedUrl }: { embedUrl: string }) {
  const [copied, setCopied] = useState(false);

  async function copyEmbedCode() {
    const code = `<iframe src="${embedUrl}" title="Slotly booking" width="100%" height="760" style="border:0;border-radius:16px;overflow:hidden;" loading="lazy"></iframe>`;
    await navigator.clipboard?.writeText(code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      className="h-7 gap-1.5 text-xs"
      onClick={copyEmbedCode}
    >
      {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
      {copied ? "Copied" : "Embed"}
    </Button>
  );
}
