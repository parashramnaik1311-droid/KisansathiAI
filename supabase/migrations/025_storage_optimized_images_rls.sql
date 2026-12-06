-- Migration 025: Provision public media buckets & RLS policies for direct client-side
-- optimized WebP/JPEG uploads (products, avatars, KYC docs, delivery proofs).
-- Idempotent and safe for production Postgres / Supabase SQL Editor.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('kisan-photos', 'kisan-photos', true, 3145728, ARRAY['image/webp', 'image/jpeg', 'image/png', 'application/json']),
  ('avatars', 'avatars', true, 1048576, ARRAY['image/webp', 'image/jpeg', 'image/png']),
  ('kyc-documents', 'kyc-documents', true, 2097152, ARRAY['image/webp', 'image/jpeg', 'image/png']),
  ('delivery-proofs', 'delivery-proofs', true, 2097152, ARRAY['image/webp', 'image/jpeg', 'image/png'])
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'kisan_media_public_read'
  ) THEN
    CREATE POLICY "kisan_media_public_read" ON storage.objects
      FOR SELECT
      USING (bucket_id IN ('kisan-photos', 'avatars', 'kyc-documents', 'delivery-proofs'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'kisan_media_auth_insert'
  ) THEN
    CREATE POLICY "kisan_media_auth_insert" ON storage.objects
      FOR INSERT TO authenticated
      WITH CHECK (bucket_id IN ('kisan-photos', 'avatars', 'kyc-documents', 'delivery-proofs'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'kisan_media_auth_update'
  ) THEN
    CREATE POLICY "kisan_media_auth_update" ON storage.objects
      FOR UPDATE TO authenticated
      USING (bucket_id IN ('kisan-photos', 'avatars', 'kyc-documents', 'delivery-proofs'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'kisan_media_auth_delete'
  ) THEN
    CREATE POLICY "kisan_media_auth_delete" ON storage.objects
      FOR DELETE TO authenticated
      USING (bucket_id IN ('kisan-photos', 'avatars', 'kyc-documents', 'delivery-proofs'));
  END IF;
END $$;
