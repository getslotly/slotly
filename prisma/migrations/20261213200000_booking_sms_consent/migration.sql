-- SMS consent recorded on the booking form. Nullable, so existing code keeps working:
-- apply this before deploying the code that reads these columns.
ALTER TABLE "bookings"
  ADD COLUMN IF NOT EXISTS "smsConsentAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "smsConsentVersion" TEXT;
