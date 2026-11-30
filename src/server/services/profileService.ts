import { eq, sql } from 'drizzle-orm';
import { getDb, isDatabaseConfigured } from '../../db/index.ts';
import { profiles } from '../../db/schema.ts';
import { createSupabaseAdminClient, isServerSupabaseConfigured } from '../../lib/supabase/server.ts';
import {
  extractPostgresError,
  formatSafeDatabaseLog,
  toPublicDatabaseErrorMessage,
} from '../utils/pgError.ts';

export const REQUIRED_PROFILE_COLUMNS = [
  'id',
  'email',
  'full_name',
  'phone',
  'preferred_language',
  'avatar_url',
  'onboarding_completed',
  'voice_consent_given',
  'voice_consent_at',
  'created_at',
  'updated_at',
] as const;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface ProfilesVerificationResult {
  ready: boolean;
  tableExists: boolean;
  missingColumns: string[];
  errorCode?: string;
  errorMessage?: string;
}

export interface EnsureUserProfileInput {
  userId: string;
  email: string;
  fullName?: string | null;
  avatarUrl?: string | null;
  preferredLanguage?: string;
}

export interface EnsureUserProfileResult {
  created: boolean;
  profileId: string;
  via?: 'existing' | 'drizzle' | 'supabase-admin';
}

/**
 * Verifies that public.profiles exists in PostgreSQL, contains all required columns,
 * and responds to a live query.
 */
export async function verifyProfilesTableReady(): Promise<ProfilesVerificationResult> {
  if (!isDatabaseConfigured()) {
    return {
      ready: false,
      tableExists: false,
      missingColumns: [...REQUIRED_PROFILE_COLUMNS],
      errorMessage: 'DATABASE_URL is not configured.',
    };
  }

  try {
    const db = getDb();
    const rows = await db.execute<{ column_name: string }>(sql`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'profiles'
    `);

    const existingCols = new Set(
      (Array.isArray(rows) ? rows : (rows as { rows?: Array<{ column_name: string }> }).rows ?? []).map(
        (r) => r.column_name,
      ),
    );

    if (existingCols.size === 0) {
      return {
        ready: false,
        tableExists: false,
        missingColumns: [...REQUIRED_PROFILE_COLUMNS],
        errorCode: '42P01',
        errorMessage:
          'Table public.profiles does not exist. Run migrations 0000, 0001, and 0002 in Supabase.',
      };
    }

    const missingColumns = REQUIRED_PROFILE_COLUMNS.filter((col) => !existingCols.has(col));
    if (missingColumns.length > 0) {
      return {
        ready: false,
        tableExists: true,
        missingColumns,
        errorCode: '42703',
        errorMessage: `Table public.profiles is missing columns: ${missingColumns.join(', ')}. Run migration 0002_ensure_profiles_schema.sql.`,
      };
    }

    // Confirm a real SELECT executes cleanly against public.profiles
    await db.select({ id: profiles.id }).from(profiles).limit(1);

    return {
      ready: true,
      tableExists: true,
      missingColumns: [],
    };
  } catch (err) {
    const pg = formatSafeDatabaseLog('verifyProfilesTableReady', err);
    return {
      ready: false,
      tableExists: false,
      missingColumns: [...REQUIRED_PROFILE_COLUMNS],
      errorCode: pg.code,
      errorMessage: toPublicDatabaseErrorMessage(err),
    };
  }
}

/**
 * Safely ensures a profile row exists for the verified authenticated Supabase user.
 * - Checks for an existing profile first to avoid duplicate insertions on every request.
 * - Handles all optional fields explicitly so missing column defaults never break inserts.
 * - Falls back to server-side Supabase Admin client if PostgreSQL role is constrained by RLS (42501).
 */
export async function ensureUserProfile(
  input: EnsureUserProfileInput,
): Promise<EnsureUserProfileResult> {
  if (!input.userId || !UUID_REGEX.test(input.userId)) {
    throw new Error('Authenticated user ID is missing or not a valid UUID.');
  }

  const db = getDb();

  // 1. Check existing profile first to avoid duplicate insertion on normal API traffic
  try {
    const [existing] = await db
      .select({ id: profiles.id })
      .from(profiles)
      .where(eq(profiles.id, input.userId))
      .limit(1);

    if (existing) {
      return { created: false, profileId: existing.id, via: 'existing' };
    }
  } catch (selectErr) {
    const pg = formatSafeDatabaseLog('ensureUserProfile:select', selectErr);
    throw new Error(toPublicDatabaseErrorMessage(selectErr), {
      cause: pg,
    });
  }

  // 2. Insert new profile with explicit optional defaults & primary key conflict target
  const safeEmail = (input.email ?? '').trim();
  const safeFullName = input.fullName?.trim() ? input.fullName.trim().slice(0, 120) : '';
  const safeAvatarUrl = input.avatarUrl?.trim() ? input.avatarUrl.trim() : null;
  const safeLanguage = input.preferredLanguage?.trim() || 'en';

  try {
    await db
      .insert(profiles)
      .values({
        id: input.userId,
        email: safeEmail,
        fullName: safeFullName,
        phone: null,
        preferredLanguage: safeLanguage,
        avatarUrl: safeAvatarUrl,
        onboardingCompleted: false,
        voiceConsentGiven: false,
        voiceConsentAt: null,
      })
      .onConflictDoNothing({ target: profiles.id });

    return { created: true, profileId: input.userId, via: 'drizzle' };
  } catch (insertErr) {
    const pg = extractPostgresError(insertErr);

    // 3. Handle RLS block (42501) using privileged server-only Supabase client (never exposed to browser)
    if (pg.code === '42501' && isServerSupabaseConfigured()) {
      const admin = createSupabaseAdminClient();
      const { error: adminErr } = await admin.from('profiles').upsert(
        {
          id: input.userId,
          email: safeEmail,
          full_name: safeFullName,
          phone: null,
          preferred_language: safeLanguage,
          avatar_url: safeAvatarUrl,
          onboarding_completed: false,
          voice_consent_given: false,
          voice_consent_at: null,
        },
        { onConflict: 'id', ignoreDuplicates: true },
      );

      if (!adminErr) {
        return { created: true, profileId: input.userId, via: 'supabase-admin' };
      }
      formatSafeDatabaseLog('ensureUserProfile:supabaseAdminFallback', adminErr);
    }

    // 4. Handle concurrent duplicate insert race (23505) if row now exists for this user ID
    if (pg.code === '23505') {
      const [concurrent] = await db
        .select({ id: profiles.id })
        .from(profiles)
        .where(eq(profiles.id, input.userId))
        .limit(1);
      if (concurrent) {
        return { created: false, profileId: concurrent.id, via: 'existing' };
      }
    }

    formatSafeDatabaseLog('ensureUserProfile:insert', insertErr);
    throw new Error(toPublicDatabaseErrorMessage(insertErr), { cause: pg });
  }
}
