// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  KeyRound,
  RotateCcw,
  Search,
  Send,
  Trash2,
  Webhook,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

type ApiKey = {
  id: string;
  name: string;
  keyPrefix: string;
  lastUsedAt: string | Date | null;
  createdAt: string | Date;
};

type WebhookEndpoint = {
  id: string;
  url: string;
  events: WebhookEvent[];
  active: boolean;
  createdAt: string | Date;
  deliveries: Array<{
    id: string;
    eventType: WebhookEvent;
    success: boolean;
    statusCode: number | null;
    error: string | null;
    attempt: number;
    maxAttempts: number;
    nextAttemptAt: string | Date | null;
    createdAt: string | Date;
  }>;
};

type WebhookOpsDelivery = {
  id: string;
  endpointId: string;
  endpointUrl: string;
  eventType: WebhookEvent;
  statusCode: number | null;
  error: string | null;
  attempt: number;
  maxAttempts: number;
  nextAttemptAt: string | Date | null;
  createdAt: string | Date;
};

type WebhookEvent =
  | "BOOKING_CREATED"
  | "BOOKING_APPROVED"
  | "BOOKING_DECLINED"
  | "BOOKING_PAYMENT_REQUESTED"
  | "BOOKING_PAID"
  | "BOOKING_CANCELLED"
  | "BOOKING_RESCHEDULED"
  | "BOOKING_NO_SHOW";

const EVENTS: Array<{ value: WebhookEvent; label: string }> = [
  { value: "BOOKING_CREATED", label: "Booking created" },
  { value: "BOOKING_APPROVED", label: "Booking approved" },
  { value: "BOOKING_DECLINED", label: "Booking declined" },
  { value: "BOOKING_PAYMENT_REQUESTED", label: "Payment requested" },
  { value: "BOOKING_PAID", label: "Booking paid" },
  { value: "BOOKING_CANCELLED", label: "Booking canceled" },
  { value: "BOOKING_RESCHEDULED", label: "Booking rescheduled" },
  { value: "BOOKING_NO_SHOW", label: "Booking no-show" },
];

export function DeveloperPlatformManager({
  initialKeys,
  initialEndpoints,
  usageSummary,
  webhookOps,
}: {
  initialKeys: ApiKey[];
  initialEndpoints: WebhookEndpoint[];
  usageSummary: {
    totalRequests: number;
    since: string | Date;
    rateLimitPerMinute: number;
    topEndpoints: Array<{
      path: string;
      method: string;
      count: number;
      lastUsedAt: string | Date;
    }>;
  };
  webhookOps: {
    failedLast30Days: number;
    dueRetries: number;
    exhausted: number;
    recentFailures: WebhookOpsDelivery[];
  };
}) {
  const [keys, setKeys] = useState(initialKeys);
  const [endpoints, setEndpoints] = useState(initialEndpoints);
  const [opsFailures, setOpsFailures] = useState(webhookOps.recentFailures);
  const [keyName, setKeyName] = useState("Production");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [events, setEvents] = useState<WebhookEvent[]>(["BOOKING_CREATED"]);
  const [keyQuery, setKeyQuery] = useState("");
  const [webhookQuery, setWebhookQuery] = useState("");
  const [webhookStatus, setWebhookStatus] = useState<"all" | "active" | "disabled">(
    "all",
  );
  const [failureQuery, setFailureQuery] = useState("");
  const [newToken, setNewToken] = useState<string | null>(null);
  const [newSecret, setNewSecret] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [testingEndpointId, setTestingEndpointId] = useState<string | null>(null);
  const [retryingDeliveryId, setRetryingDeliveryId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function createKey() {
    setError(null);
    const res = await fetch("/api/developer/api-keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: keyName }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error ?? "Could not create API key.");
      return;
    }
    setKeys([data.key, ...keys]);
    setNewToken(data.key.token);
    setKeyName("Production");
  }

  async function revokeKey(id: string) {
    await fetch(`/api/developer/api-keys/${id}`, { method: "DELETE" });
    setKeys(keys.filter((key) => key.id !== id));
  }

  async function createWebhook() {
    setError(null);
    const res = await fetch("/api/developer/webhooks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: webhookUrl, events }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error ?? "Could not create webhook.");
      return;
    }
    setEndpoints([{ ...data.endpoint, deliveries: [] }, ...endpoints]);
    setNewSecret(data.endpoint.secret);
    setWebhookUrl("");
    setEvents(["BOOKING_CREATED"]);
  }

  async function disableWebhook(id: string) {
    await fetch(`/api/developer/webhooks/${id}`, { method: "DELETE" });
    setEndpoints(
      endpoints.map((endpoint) =>
        endpoint.id === id ? { ...endpoint, active: false } : endpoint,
      ),
    );
  }

  async function testWebhook(id: string) {
    setError(null);
    setTestingEndpointId(id);
    const res = await fetch(`/api/developer/webhooks/${id}/test`, {
      method: "POST",
    });
    setTestingEndpointId(null);
    const data = await res.json().catch(() => ({}));
    if (!res.ok && !data.delivery) {
      setError(data.error ?? "Could not send test webhook.");
      return;
    }
    setEndpoints((items) =>
      items.map((endpoint) =>
        endpoint.id === id
          ? {
              ...endpoint,
              deliveries: [data.delivery, ...endpoint.deliveries].slice(0, 5),
            }
          : endpoint,
      ),
    );
  }

  async function retryDelivery(endpointId: string, deliveryId: string) {
    setError(null);
    setRetryingDeliveryId(deliveryId);
    const res = await fetch(
      `/api/developer/webhooks/deliveries/${deliveryId}/retry`,
      { method: "POST" },
    );
    setRetryingDeliveryId(null);
    const data = await res.json().catch(() => ({}));
    if (!res.ok && !data.delivery) {
      setError(data.error ?? "Could not retry webhook delivery.");
      return;
    }
    setEndpoints((items) =>
      items.map((endpoint) =>
        endpoint.id === endpointId
          ? {
              ...endpoint,
              deliveries: [data.delivery, ...endpoint.deliveries].slice(0, 5),
            }
          : endpoint,
      ),
    );
    setOpsFailures((items) =>
      data.delivery?.success
        ? items.filter((delivery) => delivery.id !== deliveryId)
        : items.map((delivery) =>
            delivery.id === deliveryId
              ? {
                  ...delivery,
                  attempt: data.delivery?.attempt ?? delivery.attempt,
                  error: data.delivery?.error ?? delivery.error,
                  nextAttemptAt:
                    data.delivery?.nextAttemptAt ?? delivery.nextAttemptAt,
                  statusCode: data.delivery?.statusCode ?? delivery.statusCode,
                }
              : delivery,
          ),
    );
  }

  async function copy(value: string, label: string) {
    await navigator.clipboard?.writeText(value);
    setCopied(label);
    window.setTimeout(() => setCopied(null), 1500);
  }

  function toggleEvent(event: WebhookEvent, enabled: boolean) {
    const next = enabled
      ? Array.from(new Set([...events, event]))
      : events.filter((item) => item !== event);
    setEvents(next.length ? next : ["BOOKING_CREATED"]);
  }

  const normalizedKeyQuery = keyQuery.trim().toLowerCase();
  const filteredKeys = keys.filter((key) => {
    if (!normalizedKeyQuery) return true;
    return [key.name, key.keyPrefix, formatDate(key.createdAt), key.lastUsedAt ? formatDate(key.lastUsedAt) : ""]
      .some((value) => value.toLowerCase().includes(normalizedKeyQuery));
  });
  const normalizedWebhookQuery = webhookQuery.trim().toLowerCase();
  const filteredEndpoints = endpoints.filter((endpoint) => {
    const matchesStatus =
      webhookStatus === "all" ||
      (webhookStatus === "active" && endpoint.active) ||
      (webhookStatus === "disabled" && !endpoint.active);
    if (!matchesStatus) return false;
    if (!normalizedWebhookQuery) return true;
    return [
      endpoint.url,
      endpoint.active ? "active" : "disabled",
      ...endpoint.events.map(formatEvent),
      ...endpoint.deliveries.map((delivery) => formatEvent(delivery.eventType)),
    ].some((value) => value.toLowerCase().includes(normalizedWebhookQuery));
  });
  const normalizedFailureQuery = failureQuery.trim().toLowerCase();
  const filteredOpsFailures = opsFailures.filter((delivery) => {
    if (!normalizedFailureQuery) return true;
    return [
      delivery.endpointUrl,
      formatEvent(delivery.eventType),
      String(delivery.statusCode ?? ""),
      delivery.error ?? "",
      delivery.nextAttemptAt ? "retry scheduled" : "exhausted",
      formatDate(delivery.createdAt),
    ].some((value) => value.toLowerCase().includes(normalizedFailureQuery));
  });

  return (
    <div className="space-y-6">
      {error ? (
        <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <section className="rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
            <KeyRound className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">API keys</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Use Bearer tokens for Slotly API v1 requests.
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-[1fr_auto]">
          <div className="space-y-2">
            <Label htmlFor="api-key-name">Key name</Label>
            <Input
              id="api-key-name"
              value={keyName}
              onChange={(event) => setKeyName(event.target.value)}
              placeholder="Production"
            />
          </div>
          <Button className="self-end" onClick={createKey} type="button">
            Create key
          </Button>
        </div>

        {newToken ? (
          <SecretBox
            label="New API key"
            value={newToken}
            copied={copied === "token"}
            onCopy={() => copy(newToken, "token")}
          />
        ) : null}

        <div className="mt-5 space-y-3">
          {keys.length > 0 ? (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={keyQuery}
                onChange={(event) => setKeyQuery(event.target.value)}
                placeholder="Search key name, prefix, or date"
                className="pl-9"
              />
            </div>
          ) : null}
          {keys.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#AFC7FF] bg-[#F8FBFF] px-3 py-5 text-center text-sm text-muted-foreground">
              No API keys yet.
            </p>
          ) : filteredKeys.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#AFC7FF] bg-[#F8FBFF] px-3 py-5 text-center text-sm text-muted-foreground">
              No API keys match this search.
            </p>
          ) : (
            filteredKeys.map((key) => (
              <div
                key={key.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] px-3 py-3"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900">{key.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {key.keyPrefix}... · created {formatDate(key.createdAt)}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => revokeKey(key.id)}
                >
                  <Trash2 className="h-4 w-4" />
                  Revoke
                </Button>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
            <Webhook className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              Webhook operations
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Failed deliveries, due retries, and exhausted webhook attempts.
            </p>
          </div>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <OpsMetric label="Failed 30d" value={webhookOps.failedLast30Days} />
          <OpsMetric label="Due retries" value={webhookOps.dueRetries} />
          <OpsMetric label="Exhausted" value={webhookOps.exhausted} />
        </div>
        {opsFailures.length ? (
          <div className="mt-5 space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={failureQuery}
                onChange={(event) => setFailureQuery(event.target.value)}
                placeholder="Search failures by endpoint, event, error, or date"
                className="pl-9"
              />
            </div>
            {filteredOpsFailures.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[#AFC7FF] bg-[#F8FBFF] px-3 py-5 text-center text-sm text-muted-foreground">
                No failed deliveries match this search.
              </p>
            ) : null}
            {filteredOpsFailures.map((delivery) => (
              <div
                key={delivery.id}
                className="rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-3 text-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">
                      {formatEvent(delivery.eventType)}
                    </p>
                    <p className="mt-1 break-all text-xs text-muted-foreground">
                      {delivery.endpointUrl}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      attempt {delivery.attempt}/{delivery.maxAttempts} ·{" "}
                      {delivery.statusCode ?? delivery.error ?? "no response"} ·{" "}
                      {formatDate(delivery.createdAt)}
                      {delivery.nextAttemptAt
                        ? ` · retry ${formatDate(delivery.nextAttemptAt)}`
                        : ""}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      retryDelivery(delivery.endpointId, delivery.id)
                    }
                    disabled={retryingDeliveryId === delivery.id}
                  >
                    <RotateCcw className="h-4 w-4" />
                    {retryingDeliveryId === delivery.id ? "Retrying" : "Retry"}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-5 rounded-lg border border-dashed border-[#AFC7FF] bg-[#F8FBFF] px-3 py-5 text-center text-sm text-muted-foreground">
            No failed webhook deliveries in the current ops queue.
          </p>
        )}
      </section>

      <section className="rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
            <KeyRound className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">API usage</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {usageSummary.totalRequests} requests since{" "}
              {formatDate(usageSummary.since)}. Limit:{" "}
              {usageSummary.rateLimitPerMinute}/minute per key.
            </p>
          </div>
        </div>
        <div className="mt-5 space-y-2">
          {usageSummary.topEndpoints.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#AFC7FF] bg-[#F8FBFF] px-3 py-5 text-center text-sm text-muted-foreground">
              No API requests recorded yet.
            </p>
          ) : (
            usageSummary.topEndpoints.map((item) => (
              <div
                key={`${item.method}-${item.path}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] px-3 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {item.method} {item.path}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Last used {formatDate(item.lastUsedAt)}
                  </p>
                </div>
                <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#315CF6]">
                  {item.count} requests
                </span>
              </div>
            ))
          )}
        </div>
      </section>

      <section className="rounded-xl border border-[#DCE8FF] bg-white p-5 shadow-sm shadow-blue-950/[0.03]">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-lg bg-[#EEF4FF] text-[#315CF6]">
            <Webhook className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold tracking-tight">Webhooks</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Receive signed booking events in your own systems.
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="webhook-url">Endpoint URL</Label>
            <Input
              id="webhook-url"
              value={webhookUrl}
              onChange={(event) => setWebhookUrl(event.target.value)}
              placeholder="https://example.com/api/slotly/webhook"
            />
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {EVENTS.map((event) => (
              <label
                key={event.value}
                className="flex items-center justify-between gap-3 rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] px-3 py-2 text-sm"
              >
                {event.label}
                <Switch
                  checked={events.includes(event.value)}
                  onCheckedChange={(checked) => toggleEvent(event.value, checked)}
                />
              </label>
            ))}
          </div>
          <Button onClick={createWebhook} type="button">
            Add webhook
          </Button>
        </div>

        {newSecret ? (
          <SecretBox
            label="Webhook signing secret"
            value={newSecret}
            copied={copied === "secret"}
            onCopy={() => copy(newSecret, "secret")}
          />
        ) : null}

        <div className="mt-5 space-y-3">
          {endpoints.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={webhookQuery}
                  onChange={(event) => setWebhookQuery(event.target.value)}
                  placeholder="Search endpoint URL, event, or delivery"
                  className="pl-9"
                />
              </div>
              <select
                value={webhookStatus}
                onChange={(event) =>
                  setWebhookStatus(
                    event.target.value as "all" | "active" | "disabled",
                  )
                }
                className="h-10 rounded-md border border-input bg-background px-3 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <option value="all">All endpoints</option>
                <option value="active">Active only</option>
                <option value="disabled">Disabled only</option>
              </select>
            </div>
          ) : null}
          {endpoints.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#AFC7FF] bg-[#F8FBFF] px-3 py-5 text-center text-sm text-muted-foreground">
              No webhook endpoints yet.
            </p>
          ) : filteredEndpoints.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#AFC7FF] bg-[#F8FBFF] px-3 py-5 text-center text-sm text-muted-foreground">
              No webhook endpoints match these filters.
            </p>
          ) : (
            filteredEndpoints.map((endpoint) => (
              <div
                key={endpoint.id}
                className="rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] px-3 py-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {endpoint.url}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {endpoint.active ? "Active" : "Disabled"} ·{" "}
                      {endpoint.events.map(formatEvent).join(", ")}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {endpoint.active ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={testingEndpointId === endpoint.id}
                        onClick={() => testWebhook(endpoint.id)}
                      >
                        <Send className="h-4 w-4" />
                        {testingEndpointId === endpoint.id
                          ? "Sending"
                          : "Send test"}
                      </Button>
                    ) : null}
                    {endpoint.active ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => disableWebhook(endpoint.id)}
                      >
                        Disable
                      </Button>
                    ) : null}
                  </div>
                </div>
                {endpoint.deliveries.length ? (
                  <div className="mt-3 space-y-2 border-t border-[#DCE8FF] pt-3">
                    {endpoint.deliveries.map((delivery) => (
                      <div
                        key={delivery.id}
                        className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"
                      >
                        <span>
                          {delivery.success ? "Delivered" : "Failed"} ·{" "}
                          {formatEvent(delivery.eventType)} ·{" "}
                          attempt {delivery.attempt}/{delivery.maxAttempts} ·{" "}
                          {delivery.statusCode ?? delivery.error ?? "no response"} ·{" "}
                          {formatDate(delivery.createdAt)}
                          {!delivery.success && delivery.nextAttemptAt
                            ? ` · retry ${formatDate(delivery.nextAttemptAt)}`
                            : ""}
                        </span>
                        {endpoint.active ? (
                          <button
                            type="button"
                            onClick={() => retryDelivery(endpoint.id, delivery.id)}
                            disabled={retryingDeliveryId === delivery.id}
                            className="inline-flex items-center gap-1 font-medium text-[#315CF6] disabled:opacity-50"
                          >
                            <RotateCcw className="h-3 w-3" />
                            {retryingDeliveryId === delivery.id ? "Retrying" : "Retry"}
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

function SecretBox({
  label,
  value,
  copied,
  onCopy,
}: {
  label: string;
  value: string;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <div className="mt-4 rounded-lg border border-[#315CF6]/25 bg-[#EEF4FF] p-3">
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#315CF6]">
          {label}
        </p>
        <button
          type="button"
          onClick={onCopy}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#315CF6]"
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <code className="block overflow-x-auto rounded-md bg-white px-3 py-2 text-xs text-slate-700">
        {value}
      </code>
      <p className="mt-2 text-xs text-muted-foreground">
        Save this now. Slotly will not show it again.
      </p>
    </div>
  );
}

function formatDate(value: string | Date) {
  return new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function OpsMetric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-[#DCE8FF] bg-[#F8FBFF] p-3">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#315CF6]">
        {label}
      </p>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
        {value}
      </p>
    </div>
  );
}

function formatEvent(event: WebhookEvent) {
  return event
    .toLowerCase()
    .replace("booking_", "booking ")
    .replaceAll("_", " ");
}
