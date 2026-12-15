// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { lookup } from "dns/promises";
import { BlockList, isIP } from "net";

// Webhooks are sent from the server, so a webhook URL must not reach the server's
// own network: loopback, private ranges, link-local (cloud metadata), and so on.
// Self-hosters testing against a local receiver can set WEBHOOK_ALLOW_PRIVATE_URLS=true.
const blocked = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 3],
] as const) {
  blocked.addSubnet(net, prefix, "ipv4");
}
for (const [net, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
  ["64:ff9b::", 96],
] as const) {
  blocked.addSubnet(net, prefix, "ipv6");
}

function allowPrivate(): boolean {
  return process.env.WEBHOOK_ALLOW_PRIVATE_URLS === "true";
}

export function isBlockedAddress(address: string): boolean {
  const mapped = address.toLowerCase().match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return blocked.check(mapped[1], "ipv4");
  const family = isIP(address);
  if (family === 4) return blocked.check(address, "ipv4");
  if (family === 6) return blocked.check(address, "ipv6");
  return true;
}

/** Checks a webhook URL when it is saved. Returns an error message, or null. */
export function webhookUrlError(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return "Enter a valid webhook URL.";
  }
  if (allowPrivate()) {
    return url.protocol === "https:" || url.protocol === "http:"
      ? null
      : "Webhook URLs must start with https://.";
  }
  if (url.protocol !== "https:") return "Webhook URLs must start with https://.";
  if (url.username || url.password) return "Webhook URLs can't contain a username or password.";
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    (isIP(host) !== 0 && isBlockedAddress(host))
  ) {
    return "Webhook URLs must point to a public internet address.";
  }
  return null;
}

/**
 * Checks a webhook URL again just before sending: the saved hostname may now
 * resolve to a private address. Throws with a short reason when it does.
 */
export async function assertPublicWebhookTarget(raw: string): Promise<void> {
  const error = webhookUrlError(raw);
  if (error) throw new Error(error);
  if (allowPrivate()) return;
  const host = new URL(raw).hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (addresses.length === 0 || addresses.some(({ address }) => isBlockedAddress(address))) {
    throw new Error("Webhook URLs must point to a public internet address.");
  }
}
