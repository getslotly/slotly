-- Supabase hardening for Slotly.
--
-- Slotly reads and writes its tables only through Prisma on the server, connecting as the
-- table owner (which bypasses Row Level Security). The browser never queries tables through
-- Supabase's auto-generated Data API. So every table in the public schema gets RLS enabled
-- with NO policies: the anon and authenticated roles are denied by default, and the public
-- anon key cannot read or write application data.
--
-- If you later add a table, enable RLS on it in the same migration:
--   ALTER TABLE "public"."my_table" ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  t record;
BEGIN
  FOR t IN
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END
$$;

-- Prisma's own bookkeeping table: keep it out of reach of the Data API too.
DO $$
BEGIN
  IF to_regclass('public._prisma_migrations') IS NOT NULL THEN
    ALTER TABLE public._prisma_migrations ENABLE ROW LEVEL SECURITY;
  END IF;
END
$$;

-- Storage: public "avatars" bucket for profile photos and company logos.
-- Uploads happen from the browser as the signed-in user, into a folder named after their user ID.
-- Skipped automatically on plain Postgres (no Supabase storage schema).
DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NULL THEN
    RAISE NOTICE 'storage schema not found; skipping bucket setup (not a Supabase database?)';
    RETURN;
  END IF;

  INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  VALUES ('avatars', 'avatars', true, 2097152,
          ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
  ON CONFLICT (id) DO NOTHING;

  -- No SVG: the bucket is public, and an SVG can carry script that runs on the storage origin.
  -- Also tightens a bucket created by hand earlier.
  UPDATE storage.buckets
     SET allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
         file_size_limit = 2097152
   WHERE id = 'avatars';

  -- upsert uploads need SELECT on the user's own objects as well as INSERT/UPDATE.
  DROP POLICY IF EXISTS "Avatar reads in own folder" ON storage.objects;
  CREATE POLICY "Avatar reads in own folder" ON storage.objects
    FOR SELECT TO authenticated
    USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

  DROP POLICY IF EXISTS "Avatar uploads into own folder" ON storage.objects;
  CREATE POLICY "Avatar uploads into own folder" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

  DROP POLICY IF EXISTS "Avatar updates in own folder" ON storage.objects;
  CREATE POLICY "Avatar updates in own folder" ON storage.objects
    FOR UPDATE TO authenticated
    USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text)
    WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

  DROP POLICY IF EXISTS "Avatar deletes in own folder" ON storage.objects;
  CREATE POLICY "Avatar deletes in own folder" ON storage.objects
    FOR DELETE TO authenticated
    USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);
END
$$;
