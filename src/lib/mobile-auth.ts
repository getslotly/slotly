// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { createClient } from "@supabase/supabase-js";
import { getOrCreateUserFromAuthUser } from "@/lib/auth";

export async function requireMobileUser(req: Request) {
  const header = req.headers.get("authorization") ?? "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) throw new Error("UNAUTHORIZED");

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) throw new Error("AUTH_NOT_CONFIGURED");

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser(match[1]);

  if (error || !user) throw new Error("UNAUTHORIZED");
  return getOrCreateUserFromAuthUser(user);
}

export function mobileAuthErrorResponse(error: unknown) {
  if (error instanceof Error && error.message === "AUTH_NOT_CONFIGURED") {
    return Response.json(
      { error: "Mobile authentication is not configured." },
      { status: 500 },
    );
  }

  return Response.json({ error: "Unauthorized" }, { status: 401 });
}
