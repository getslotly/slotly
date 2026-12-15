-- Guest attachments ("File upload" booking questions) were stored in a public bucket, so anyone with a
-- file's URL could open it. The bucket is now private: the app reads files with the service role and gives
-- the booking's host a signed URL that expires after a minute.
--
-- Existing files stay where they are; making the bucket private covers them too. Bookings that stored a
-- file's old public URL still work: the app reads the object path from it. The old public URLs themselves
-- stop working.
--
-- Skipped automatically on plain Postgres (no Supabase storage schema).
DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NULL THEN
    RAISE NOTICE 'storage schema not found; skipping bucket setup (not a Supabase database?)';
    RETURN;
  END IF;

  INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  VALUES ('booking-attachments', 'booking-attachments', false, 5242880,
          ARRAY['application/pdf', 'application/msword',
                'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                'image/jpeg', 'image/png', 'image/webp', 'text/plain'])
  ON CONFLICT (id) DO NOTHING;

  UPDATE storage.buckets SET public = false WHERE id = 'booking-attachments';
END
$$;
