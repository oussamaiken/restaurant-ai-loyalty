-- Keep public menu/logo images readable in restaurant-logos while forcing
-- supplier receipts/invoices into a private bucket (public = false) with signed URL access.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'restaurant-logos',
    'restaurant-logos',
    TRUE,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'receipts',
    'receipts',
    FALSE,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
  )
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- RLS on storage.objects is enabled by default in Supabase (owned by supabase_storage_admin).
-- Wrap policy creation gracefully when executed as postgres in SQL Editor.
DO $$
BEGIN
  DROP POLICY IF EXISTS "public_logos_read" ON storage.objects;
  DROP POLICY IF EXISTS "tenant_storage_select" ON storage.objects;
  DROP POLICY IF EXISTS "tenant_storage_insert" ON storage.objects;
  DROP POLICY IF EXISTS "tenant_storage_update" ON storage.objects;
  DROP POLICY IF EXISTS "tenant_storage_delete" ON storage.objects;

  CREATE POLICY "public_logos_read"
    ON storage.objects FOR SELECT TO public
    USING (bucket_id = 'restaurant-logos');

  CREATE POLICY "tenant_storage_select"
    ON storage.objects FOR SELECT TO authenticated
    USING (
      bucket_id IN ('restaurant-logos', 'receipts')
      AND (storage.foldername(name))[1] IN (
        SELECT id::text FROM public.restaurants WHERE owner_id = auth.uid()
      )
    );

  CREATE POLICY "tenant_storage_insert"
    ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (
      bucket_id IN ('restaurant-logos', 'receipts')
      AND (storage.foldername(name))[1] IN (
        SELECT id::text FROM public.restaurants WHERE owner_id = auth.uid()
      )
    );

  CREATE POLICY "tenant_storage_update"
    ON storage.objects FOR UPDATE TO authenticated
    USING (
      bucket_id IN ('restaurant-logos', 'receipts')
      AND (storage.foldername(name))[1] IN (
        SELECT id::text FROM public.restaurants WHERE owner_id = auth.uid()
      )
    )
    WITH CHECK (
      bucket_id IN ('restaurant-logos', 'receipts')
      AND (storage.foldername(name))[1] IN (
        SELECT id::text FROM public.restaurants WHERE owner_id = auth.uid()
      )
    );

  CREATE POLICY "tenant_storage_delete"
    ON storage.objects FOR DELETE TO authenticated
    USING (
      bucket_id IN ('restaurant-logos', 'receipts')
      AND (storage.foldername(name))[1] IN (
        SELECT id::text FROM public.restaurants WHERE owner_id = auth.uid()
      )
    );
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE 'storage.objects is owned by supabase_storage_admin; receipts bucket remains private (public = false) via signed URLs.';
END
$$;
