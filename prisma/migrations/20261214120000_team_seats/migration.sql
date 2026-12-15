-- Seats bought on the Team plan (Stripe subscription quantity).
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "teamSeats" INTEGER;
