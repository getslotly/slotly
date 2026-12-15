// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

const VERCEL_API_URL = "https://api.vercel.com";

type VercelDomainResult =
  | { ok: true; configured: true; message: string }
  | { ok: true; configured: false; message: string }
  | { ok: false; configured: false; message: string };

export function isVercelDomainAutomationConfigured() {
  return Boolean(process.env.VERCEL_API_TOKEN && process.env.VERCEL_PROJECT_ID);
}

export async function addVercelProjectDomain(
  domain: string,
): Promise<VercelDomainResult> {
  const token = process.env.VERCEL_API_TOKEN;
  const projectId = process.env.VERCEL_PROJECT_ID;
  if (!token || !projectId) {
    return {
      ok: true,
      configured: false,
      message: "Vercel automation is not configured. Add this domain in Vercel manually.",
    };
  }

  const res = await fetch(
    `${VERCEL_API_URL}/v10/projects/${encodeURIComponent(
      projectId,
    )}/domains${teamQuery()}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name: domain }),
    },
  );

  if (res.ok) {
    return {
      ok: true,
      configured: true,
      message: "Domain was added to the Vercel project.",
    };
  }

  const details = await readVercelError(res);
  if (res.status === 409 || /already/i.test(details)) {
    return {
      ok: true,
      configured: true,
      message: "Domain is already attached to the Vercel project.",
    };
  }

  return {
    ok: false,
    configured: false,
    message: `Vercel domain setup failed: ${details}`,
  };
}

export async function removeVercelProjectDomain(domain: string) {
  const token = process.env.VERCEL_API_TOKEN;
  const projectId = process.env.VERCEL_PROJECT_ID;
  if (!token || !projectId) {
    return {
      ok: true,
      configured: false,
      message: "Vercel automation is not configured.",
    };
  }

  const res = await fetch(
    `${VERCEL_API_URL}/v9/projects/${encodeURIComponent(
      projectId,
    )}/domains/${encodeURIComponent(domain)}${teamQuery()}`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    },
  );

  if (res.ok || res.status === 404) {
    return {
      ok: true,
      configured: true,
      message: "Domain was removed from the Vercel project.",
    };
  }

  return {
    ok: false,
    configured: true,
    message: `Vercel domain removal failed: ${await readVercelError(res)}`,
  };
}

function teamQuery() {
  const teamId = process.env.VERCEL_TEAM_ID;
  return teamId ? `?teamId=${encodeURIComponent(teamId)}` : "";
}

async function readVercelError(res: Response) {
  const fallback = `${res.status} ${res.statusText}`.trim();
  const body = await res.json().catch(() => null);
  if (
    body &&
    typeof body === "object" &&
    "error" in body &&
    body.error &&
    typeof body.error === "object" &&
    "message" in body.error &&
    typeof body.error.message === "string"
  ) {
    return body.error.message;
  }
  return fallback;
}
