-- VoiceFirst Migration 0001: Auth Profile Trigger, Row-Level Security (RLS) on all 21 tables,
-- and Private Supabase Storage Buckets + Storage Policies.

-- 1. Auto-create profile when a new Supabase Auth user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name', ''),
    NEW.raw_user_meta_data ->> 'avatar_url'
  )
  ON CONFLICT (id) DO UPDATE
  SET
    email = EXCLUDED.email,
    full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), public.profiles.full_name),
    avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url),
    updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 2. Security-definer membership helper functions (prevents recursive RLS evaluation)
CREATE OR REPLACE FUNCTION public.user_has_business_access(target_business_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.business_members bm
    WHERE bm.business_id = target_business_id
      AND bm.user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1
    FROM public.businesses b
    WHERE b.id = target_business_id
      AND b.owner_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.user_has_business_role(target_business_id uuid, allowed_roles text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.business_members bm
    WHERE bm.business_id = target_business_id
      AND bm.user_id = auth.uid()
      AND bm.role = ANY(allowed_roles)
  )
  OR (
    'owner' = ANY(allowed_roles)
    AND EXISTS (
      SELECT 1
      FROM public.businesses b
      WHERE b.id = target_business_id
        AND b.owner_id = auth.uid()
    )
  );
$$;

-- 3. Enable Row-Level Security on ALL 21 tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.material_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cost_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pricing_recommendations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voice_transcripts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketing_contents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalogues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalogue_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- 4. Profiles policies
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT USING (id = auth.uid());

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- 5. Businesses policies
DROP POLICY IF EXISTS "businesses_select_member" ON public.businesses;
CREATE POLICY "businesses_select_member" ON public.businesses
  FOR SELECT USING (public.user_has_business_access(id));

DROP POLICY IF EXISTS "businesses_insert_owner" ON public.businesses;
CREATE POLICY "businesses_insert_owner" ON public.businesses
  FOR INSERT WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "businesses_update_owner_manager" ON public.businesses;
CREATE POLICY "businesses_update_owner_manager" ON public.businesses
  FOR UPDATE USING (public.user_has_business_role(id, ARRAY['owner', 'manager', 'administrator']))
  WITH CHECK (public.user_has_business_role(id, ARRAY['owner', 'manager', 'administrator']));

DROP POLICY IF EXISTS "businesses_delete_owner" ON public.businesses;
CREATE POLICY "businesses_delete_owner" ON public.businesses
  FOR DELETE USING (owner_id = auth.uid());

-- 6. Business Members policies
DROP POLICY IF EXISTS "business_members_select_member" ON public.business_members;
CREATE POLICY "business_members_select_member" ON public.business_members
  FOR SELECT USING (public.user_has_business_access(business_id));

DROP POLICY IF EXISTS "business_members_insert_owner" ON public.business_members;
CREATE POLICY "business_members_insert_owner" ON public.business_members
  FOR INSERT WITH CHECK (public.user_has_business_role(business_id, ARRAY['owner', 'administrator']));

DROP POLICY IF EXISTS "business_members_update_owner" ON public.business_members;
CREATE POLICY "business_members_update_owner" ON public.business_members
  FOR UPDATE USING (public.user_has_business_role(business_id, ARRAY['owner', 'administrator']))
  WITH CHECK (public.user_has_business_role(business_id, ARRAY['owner', 'administrator']));

DROP POLICY IF EXISTS "business_members_delete_owner" ON public.business_members;
CREATE POLICY "business_members_delete_owner" ON public.business_members
  FOR DELETE USING (public.user_has_business_role(business_id, ARRAY['owner', 'administrator']));

-- 7. Standard business-owned table policies (SELECT for all business members, mutations role-checked)
DO $$
DECLARE
  tbl text;
  business_tables text[] := ARRAY[
    'suppliers',
    'inventory',
    'supplier_materials',
    'material_prices',
    'products',
    'product_images',
    'product_materials',
    'cost_records',
    'pricing_recommendations',
    'sales_records',
    'marketing_contents',
    'catalogues',
    'catalogue_products',
    'notifications'
  ];
BEGIN
  FOREACH tbl IN ARRAY business_tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS "%I_select_member" ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY "%I_select_member" ON public.%I FOR SELECT USING (public.user_has_business_access(business_id));',
      tbl, tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS "%I_insert_staff" ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY "%I_insert_staff" ON public.%I FOR INSERT WITH CHECK (public.user_has_business_role(business_id, ARRAY[''owner'', ''manager'', ''staff'', ''administrator'']));',
      tbl, tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS "%I_update_manager" ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY "%I_update_manager" ON public.%I FOR UPDATE USING (public.user_has_business_role(business_id, ARRAY[''owner'', ''manager'', ''administrator''])) WITH CHECK (public.user_has_business_role(business_id, ARRAY[''owner'', ''manager'', ''administrator'']));',
      tbl, tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS "%I_delete_owner_manager" ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY "%I_delete_owner_manager" ON public.%I FOR DELETE USING (public.user_has_business_role(business_id, ARRAY[''owner'', ''manager'', ''administrator'']));',
      tbl, tbl
    );
  END LOOP;
END $$;

-- 8. Conversations, Messages & Voice Transcripts (users can also manage/delete their own voice transcripts)
DROP POLICY IF EXISTS "conversations_select_member" ON public.conversations;
CREATE POLICY "conversations_select_member" ON public.conversations
  FOR SELECT USING (public.user_has_business_access(business_id));

DROP POLICY IF EXISTS "conversations_insert_member" ON public.conversations;
CREATE POLICY "conversations_insert_member" ON public.conversations
  FOR INSERT WITH CHECK (
    user_id = auth.uid() AND public.user_has_business_access(business_id)
  );

DROP POLICY IF EXISTS "conversations_update_owner" ON public.conversations;
CREATE POLICY "conversations_update_owner" ON public.conversations
  FOR UPDATE USING (user_id = auth.uid() OR public.user_has_business_role(business_id, ARRAY['owner', 'administrator']));

DROP POLICY IF EXISTS "conversations_delete_owner" ON public.conversations;
CREATE POLICY "conversations_delete_owner" ON public.conversations
  FOR DELETE USING (user_id = auth.uid() OR public.user_has_business_role(business_id, ARRAY['owner', 'administrator']));

DROP POLICY IF EXISTS "conversation_messages_select_member" ON public.conversation_messages;
CREATE POLICY "conversation_messages_select_member" ON public.conversation_messages
  FOR SELECT USING (public.user_has_business_access(business_id));

DROP POLICY IF EXISTS "conversation_messages_insert_member" ON public.conversation_messages;
CREATE POLICY "conversation_messages_insert_member" ON public.conversation_messages
  FOR INSERT WITH CHECK (public.user_has_business_access(business_id));

DROP POLICY IF EXISTS "conversation_messages_delete_owner" ON public.conversation_messages;
CREATE POLICY "conversation_messages_delete_owner" ON public.conversation_messages
  FOR DELETE USING (public.user_has_business_role(business_id, ARRAY['owner', 'administrator']));

DROP POLICY IF EXISTS "voice_transcripts_select_member" ON public.voice_transcripts;
CREATE POLICY "voice_transcripts_select_member" ON public.voice_transcripts
  FOR SELECT USING (public.user_has_business_access(business_id));

DROP POLICY IF EXISTS "voice_transcripts_insert_own" ON public.voice_transcripts;
CREATE POLICY "voice_transcripts_insert_own" ON public.voice_transcripts
  FOR INSERT WITH CHECK (
    user_id = auth.uid() AND public.user_has_business_access(business_id)
  );

DROP POLICY IF EXISTS "voice_transcripts_update_own" ON public.voice_transcripts;
CREATE POLICY "voice_transcripts_update_own" ON public.voice_transcripts
  FOR UPDATE USING (user_id = auth.uid());

DROP POLICY IF EXISTS "voice_transcripts_delete_own" ON public.voice_transcripts;
CREATE POLICY "voice_transcripts_delete_own" ON public.voice_transcripts
  FOR DELETE USING (user_id = auth.uid() OR public.user_has_business_role(business_id, ARRAY['owner', 'administrator']));

-- 9. Audit Logs (read-only for owner/admin, insert via authenticated member or service role)
DROP POLICY IF EXISTS "audit_logs_select_owner_admin" ON public.audit_logs;
CREATE POLICY "audit_logs_select_owner_admin" ON public.audit_logs
  FOR SELECT USING (
    business_id IS NOT NULL AND public.user_has_business_role(business_id, ARRAY['owner', 'administrator'])
  );

DROP POLICY IF EXISTS "audit_logs_insert_member" ON public.audit_logs;
CREATE POLICY "audit_logs_insert_member" ON public.audit_logs
  FOR INSERT WITH CHECK (
    business_id IS NULL OR public.user_has_business_access(business_id)
  );

-- 10. Private Supabase Storage Buckets (product-images & business-documents)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'product-images',
    'product-images',
    false,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'business-documents',
    'business-documents',
    false,
    10485760,
    ARRAY['application/pdf', 'image/png', 'image/jpeg']
  )
ON CONFLICT (id) DO UPDATE
SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage RLS Policies: path convention is "<business_id>/<filename>"
DROP POLICY IF EXISTS "storage_product_images_select" ON storage.objects;
CREATE POLICY "storage_product_images_select" ON storage.objects
  FOR SELECT USING (
    bucket_id IN ('product-images', 'business-documents')
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND public.user_has_business_access(((storage.foldername(name))[1])::uuid)
  );

DROP POLICY IF EXISTS "storage_product_images_insert" ON storage.objects;
CREATE POLICY "storage_product_images_insert" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id IN ('product-images', 'business-documents')
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND public.user_has_business_role(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['owner', 'manager', 'staff', 'administrator']
    )
  );

DROP POLICY IF EXISTS "storage_product_images_update" ON storage.objects;
CREATE POLICY "storage_product_images_update" ON storage.objects
  FOR UPDATE USING (
    bucket_id IN ('product-images', 'business-documents')
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND public.user_has_business_role(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['owner', 'manager', 'administrator']
    )
  );

DROP POLICY IF EXISTS "storage_product_images_delete" ON storage.objects;
CREATE POLICY "storage_product_images_delete" ON storage.objects
  FOR DELETE USING (
    bucket_id IN ('product-images', 'business-documents')
    AND auth.role() = 'authenticated'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND public.user_has_business_role(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['owner', 'manager', 'administrator']
    )
  );