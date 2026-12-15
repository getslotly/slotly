// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC
import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: unknown }) =>
    createElement("a", { href }, children as never),
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/dashboard" }));
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));

const { Sidebar } = await import("@/components/dashboard/sidebar");

function links(props: Parameters<typeof Sidebar>[0]) {
  const html = renderToStaticMarkup(createElement(Sidebar, props));
  return [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
}

describe("dashboard side menu", () => {
  it("gives a Standard user Billing, but not Teams or Organizations", () => {
    const hrefs = links({ username: "sam", role: "USER", showTeams: false });
    expect(hrefs).toContain("/dashboard/billing");
    expect(hrefs).toContain("/dashboard/settings");
    expect(hrefs).not.toContain("/dashboard/teams");
    expect(hrefs).not.toContain("/dashboard/organizations");
    expect(hrefs).not.toContain("/admin");
  });

  it("shows Teams and Organizations to Team-plan users and team members", () => {
    const hrefs = links({ username: "tia", role: "USER", showTeams: true });
    expect(hrefs).toContain("/dashboard/teams");
    expect(hrefs).toContain("/dashboard/organizations");
    expect(hrefs).toContain("/dashboard/billing");
  });

  it("gives a super admin Admin but no Billing link", () => {
    const hrefs = links({ username: "root", role: "SUPER_ADMIN" });
    expect(hrefs).toContain("/admin");
    expect(hrefs).toContain("/dashboard/teams");
    expect(hrefs).not.toContain("/dashboard/billing");
  });
});
