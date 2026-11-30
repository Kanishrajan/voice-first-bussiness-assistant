-- VoiceFirst Migration 0002: Ensure public.profiles matches Drizzle ORM schema,
-- column defaults, constraints, RLS policies, and auth signup trigger.
-- Non-destructive: preserves all existing tables, user profiles, and business data.

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY NOT NULL,
  email text NOT NULL DEFAULT '',
  full_name text,
  phone text,
  preferred_language text NOT NULL DEFAULT 'en',
  avatar_url text,
  onboarding_completed boolean NOT NULL DEFAULT false,
  voice_consent_given boolean NOT NULL DEFAULT false,
  voice_consent_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Add any columns missing from pre-existing Supabase profiles tables
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS full_name text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS preferred_language text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS onboarding_completed boolean;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS voice_consent_given boolean;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS voice_consent_at timestamp with time zone;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS created_at timestamp with time zone;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS updated_at timestamp with time zone;

-- Backfill NULLs safely before applying defaults/NOT NULL constraints
UPDATE public.profiles
SET
  email = COALESCE(email, ''),
  preferred_language = COALESCE(preferred_language, 'en'),
  onboarding_completed = COALESCE(onboarding_completed, false),
  voice_consent_given = COALESCE(voice_consent_given, false),
  created_at = COALESCE(created_at, now()),
  updated_at = COALESCE(updated_at, now())
WHERE
  email IS NULL
  OR preferred_language IS NULL
  OR onboarding_completed IS NULL
  OR voice_consent_given IS NULL
  OR created_at IS NULL
  OR updated_at IS NULL;

-- Ensure column defaults and NOT NULL alignment with Drizzle schema
ALTER TABLE public.profiles ALTER COLUMN email SET DEFAULT '';
ALTER TABLE public.profiles ALTER COLUMN email SET NOT NULL;
ALTER TABLE public.profiles ALTER COLUMN preferred_language SET DEFAULT 'en';
ALTER TABLE public.profiles ALTER COLUMN preferred_language SET NOT NULL;
ALTER TABLE public.profiles ALTER COLUMN onboarding_completed SET DEFAULT false;
ALTER TABLE public.profiles ALTER COLUMN onboarding_completed SET NOT NULL;
ALTER TABLE public.profiles ALTER COLUMN voice_consent_given SET DEFAULT false;
ALTER TABLE public.profiles ALTER COLUMN voice_consent_given SET NOT NULL;
ALTER TABLE public.profiles ALTER COLUMN created_at SET DEFAULT now();
ALTER TABLE public.profiles ALTER COLUMN created_at SET NOT NULL;
ALTER TABLE public.profiles ALTER COLUMN updated_at SET DEFAULT now();
ALTER TABLE public.profiles ALTER COLUMN updated_at SET NOT NULL;

-- Ensure primary key on id if a pre-existing table lacked one
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.profiles'::regclass
      AND contype = 'p'
  ) THEN
    ALTER TABLE public.profiles ADD PRIMARY KEY (id);
  END IF;
END $$;

-- Ensure RLS is enabled with strict user-owned policies (id = auth.uid())
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT USING (id = auth.uid());

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- Ensure Supabase Auth trigger populates all defaults safely on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (
    id,
    email,
    full_name,
    preferred_language,
    avatar_url,
    onboarding_completed,
    voice_consent_given,
    created_at,
    updated_at
  )
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name', ''),
    'en',
    NEW.raw_user_meta_data ->> 'avatar_url',
    false,
    false,
    NOW(),
    NOW()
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
