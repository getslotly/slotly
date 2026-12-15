-- Paid-plan waitlist (email only). New table, no effect on existing data.
CREATE TABLE IF NOT EXISTS "waitlist_signups" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "plan" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "waitlist_signups_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "waitlist_signups_email_plan_key" ON "waitlist_signups"("email", "plan");
-- Server-only table. Signups are written only by POST /api/waitlist, which connects as the database
-- owner through Prisma. The public Supabase API roles get no access: RLS is on with no policies (deny all),
-- and their table privileges are revoked as well, so the email list can't be read or written from a browser.
ALTER TABLE "waitlist_signups" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "waitlist_signups" FROM anon, authenticated;
