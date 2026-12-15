// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const sessionUser = vi.fn();
const findBooking = vi.fn();
const createSignedUrl = vi.fn();

vi.mock("@/lib/auth", () => ({ getSessionUser: () => sessionUser() }));
vi.mock("@/lib/prisma", () => ({ prisma: { booking: { findUnique: (...a: unknown[]) => findBooking(...a) } } }));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ storage: { from: () => ({ createSignedUrl: (...a: unknown[]) => createSignedUrl(...a) }) } }),
}));

const PATH = "evt1/q1/1765000000000-0123456789abcdef.pdf";
const env = { ...process.env };

beforeAll(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://abc.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role";
});
afterAll(() => {
  process.env = env;
});
beforeEach(() => {
  sessionUser.mockReset();
  findBooking.mockReset();
  createSignedUrl.mockReset().mockResolvedValue({ data: { signedUrl: "https://abc.supabase.co/signed" }, error: null });
});

async function open(bookingId = "b1", questionId = "q1") {
  const { GET } = await import("@/app/booking/attachments/[bookingId]/[questionId]/route");
  return GET(new Request(`http://localhost/booking/attachments/${bookingId}/${questionId}`), {
    params: Promise.resolve({ bookingId, questionId }),
  });
}

function booking(hostId: string, answer: string) {
  return { eventTypeId: "evt1", customAnswers: { q1: answer }, eventType: { userId: hostId } };
}

describe("opening a guest's attachment", () => {
  it("sends a signed-out visitor to sign in", async () => {
    sessionUser.mockResolvedValue(null);
    const res = await open();
    expect(res.headers.get("location")).toContain("/login?next=%2Fbooking%2Fattachments%2Fb1%2Fq1");
    expect(findBooking).not.toHaveBeenCalled();
  });

  it("redirects the host to a one-minute signed URL", async () => {
    sessionUser.mockResolvedValue({ id: "host" });
    findBooking.mockResolvedValue(booking("host", `slotly-attachment:${PATH}`));
    const res = await open();
    expect(createSignedUrl).toHaveBeenCalledWith(PATH, 60);
    expect(res.headers.get("location")).toBe("https://abc.supabase.co/signed");
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("works for a booking that stored the old public URL", async () => {
    sessionUser.mockResolvedValue({ id: "host" });
    findBooking.mockResolvedValue(
      booking("host", `https://abc.supabase.co/storage/v1/object/public/booking-attachments/${PATH}`),
    );
    await open();
    expect(createSignedUrl).toHaveBeenCalledWith(PATH, 60);
  });

  it("gives anyone else a 404", async () => {
    sessionUser.mockResolvedValue({ id: "someone-else" });
    findBooking.mockResolvedValue(booking("host", `slotly-attachment:${PATH}`));
    expect((await open()).status).toBe(404);
    expect(createSignedUrl).not.toHaveBeenCalled();
  });

  it("won't sign a file from another event type, even for a host", async () => {
    sessionUser.mockResolvedValue({ id: "host" });
    findBooking.mockResolvedValue(booking("host", "slotly-attachment:evt9/q1/1765000000000-0123456789abcdef.pdf"));
    expect((await open()).status).toBe(404);
    expect(createSignedUrl).not.toHaveBeenCalled();
  });
});
