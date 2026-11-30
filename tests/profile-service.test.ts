import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  extractPostgresError,
  formatSafeDatabaseLog,
  toPublicDatabaseErrorMessage,
} from '../src/server/utils/pgError.ts';

const mockDb = {
  select: vi.fn(),
  insert: vi.fn(),
  execute: vi.fn(),
};

const mockUpsert = vi.fn();
const mockAdminClient = {
  from: vi.fn(() => ({
    upsert: mockUpsert,
  })),
};

let serverSupabaseConfigured = true;
let databaseConfigured = true;

vi.mock('../src/db/index.ts', () => ({
  getDb: () => mockDb,
  isDatabaseConfigured: () => databaseConfigured,
}));

vi.mock('../src/lib/supabase/server.ts', () => ({
  createSupabaseAdminClient: () => mockAdminClient,
  isServerSupabaseConfigured: () => serverSupabaseConfigured,
}));

const { ensureUserProfile, REQUIRED_PROFILE_COLUMNS, verifyProfilesTableReady } = await import(
  '../src/server/services/profileService.ts'
);

const AUTH_USER_ID = '11111111-2222-4333-8444-555555555555';

describe('Profile Creation, Existing-Profile Login, RLS Fallback & Diagnostics', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    serverSupabaseConfigured = true;
    databaseConfigured = true;
  });

  it('skips insert on existing-profile login to prevent duplicate profile insertion', async () => {
    const limitMock = vi.fn().mockResolvedValue([{ id: AUTH_USER_ID }]);
    const whereMock = vi.fn(() => ({ limit: limitMock }));
    const fromMock = vi.fn(() => ({ where: whereMock }));
    mockDb.select.mockReturnValue({ from: fromMock });

    const res = await ensureUserProfile({
      userId: AUTH_USER_ID,
      email: 'artisan@madurai.in',
      fullName: 'Meenakshi',
    });

    expect(res).toEqual({
      created: false,
      profileId: AUTH_USER_ID,
      via: 'existing',
    });
    expect(mockDb.insert).not.toHaveBeenCalled();
  });

  it('creates a new profile with explicit optional defaults and primary key conflict target', async () => {
    const limitMock = vi.fn().mockResolvedValue([]);
    const whereMock = vi.fn(() => ({ limit: limitMock }));
    const fromMock = vi.fn(() => ({ where: whereMock }));
    mockDb.select.mockReturnValue({ from: fromMock });

    const onConflictMock = vi.fn().mockResolvedValue(undefined);
    const valuesMock = vi.fn(() => ({ onConflictDoNothing: onConflictMock }));
    mockDb.insert.mockReturnValue({ values: valuesMock });

    const res = await ensureUserProfile({
      userId: AUTH_USER_ID,
      email: 'new-artisan@madurai.in',
      fullName: '  Kavitha Devi  ',
      avatarUrl: null,
    });

    expect(res).toEqual({
      created: true,
      profileId: AUTH_USER_ID,
      via: 'drizzle',
    });

    expect(valuesMock).toHaveBeenCalledWith({
      id: AUTH_USER_ID,
      email: 'new-artisan@madurai.in',
      fullName: 'Kavitha Devi',
      phone: null,
      preferredLanguage: 'en',
      avatarUrl: null,
      onboardingCompleted: false,
      voiceConsentGiven: false,
      voiceConsentAt: null,
    });
    expect(onConflictMock).toHaveBeenCalledWith({
      target: expect.anything(),
    });
  });

  it('falls back to server-side Supabase Admin client when PostgreSQL RLS (42501) blocks direct insert', async () => {
    const limitMock = vi.fn().mockResolvedValue([]);
    mockDb.select.mockReturnValue({
      from: vi.fn(() => ({ where: vi.fn(() => ({ limit: limitMock })) })),
    });

    const rlsCause = Object.assign(new Error('new row violates row-level security policy for table "profiles"'), {
      code: '42501',
      table: 'profiles',
    });
    const drizzleErr = new Error(
      'Failed query: insert into profiles (...) values (...) on conflict do nothing',
      { cause: rlsCause },
    );

    mockDb.insert.mockReturnValue({
      values: vi.fn(() => ({
        onConflictDoNothing: vi.fn().mockRejectedValue(drizzleErr),
      })),
    });

    mockUpsert.mockResolvedValue({ error: null });

    const res = await ensureUserProfile({
      userId: AUTH_USER_ID,
      email: 'rls-test@madurai.in',
      fullName: 'Ramesh',
    });

    expect(res).toEqual({
      created: true,
      profileId: AUTH_USER_ID,
      via: 'supabase-admin',
    });
    expect(mockAdminClient.from).toHaveBeenCalledWith('profiles');
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        id: AUTH_USER_ID,
        email: 'rls-test@madurai.in',
        onboarding_completed: false,
      }),
      { onConflict: 'id', ignoreDuplicates: true },
    );
  });

  it('rejects non-UUID user IDs before querying database', async () => {
    await expect(
      ensureUserProfile({ userId: 'not-a-uuid', email: 'a@b.com' }),
    ).rejects.toThrow(/not a valid UUID/i);
    expect(mockDb.select).not.toHaveBeenCalled();
  });

  it('unwraps Drizzle cause errors and logs without exposing sensitive user PII', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const pgCause = Object.assign(new Error('column "preferred_language" of relation "profiles" does not exist'), {
      code: '42703',
      detail: 'Key (email)=(secret-user@example.com) mismatch',
      table_name: 'profiles',
      column_name: 'preferred_language',
    });
    const drizzleErr = new Error(
      'Failed query: insert into profiles (...) values ($1, $2)\nparams: 1111,secret-user@example.com',
      { cause: pgCause },
    );

    const extracted = extractPostgresError(drizzleErr);
    expect(extracted.code).toBe('42703');
    expect(extracted.column).toBe('preferred_language');

    formatSafeDatabaseLog('test-context', drizzleErr);
    const loggedPayload = JSON.stringify(consoleSpy.mock.calls[0]);
    expect(loggedPayload).not.toContain('secret-user@example.com');
    expect(loggedPayload).toContain('42703');

    const publicMsg = toPublicDatabaseErrorMessage(drizzleErr);
    expect(publicMsg).toContain('0002_ensure_profiles_schema.sql');

    consoleSpy.mockRestore();
  });

  it('verifies profiles table columns accurately and never reports ready when columns are missing', async () => {
    // Missing preferred_language & onboarding_completed
    mockDb.execute.mockResolvedValue([
      { column_name: 'id' },
      { column_name: 'email' },
      { column_name: 'full_name' },
    ]);

    const incomplete = await verifyProfilesTableReady();
    expect(incomplete.ready).toBe(false);
    expect(incomplete.tableExists).toBe(true);
    expect(incomplete.missingColumns).toContain('preferred_language');
    expect(incomplete.missingColumns).toContain('onboarding_completed');

    // All columns present
    mockDb.execute.mockResolvedValue(REQUIRED_PROFILE_COLUMNS.map((c) => ({ column_name: c })));
    mockDb.select.mockReturnValue({
      from: vi.fn(() => ({ limit: vi.fn().mockResolvedValue([]) })),
    });

    const ready = await verifyProfilesTableReady();
    expect(ready.ready).toBe(true);
    expect(ready.missingColumns).toEqual([]);
  });

  it('includes non-destructive SQL migration 0002 registered in Drizzle journal matching all schema columns', () => {
    const sql0002 = fs.readFileSync(
      path.resolve(process.cwd(), 'src/db/migrations/0002_ensure_profiles_schema.sql'),
      'utf8',
    );
    expect(sql0002.toUpperCase()).not.toContain('DROP TABLE');
    expect(sql0002).toContain('ENABLE ROW LEVEL SECURITY');
    expect(sql0002).toContain('profiles_insert_own');
    for (const col of REQUIRED_PROFILE_COLUMNS) {
      expect(sql0002).toContain(col);
    }

    const journal = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'src/db/migrations/meta/_journal.json'), 'utf8'),
    ) as { entries: Array<{ tag: string }> };
    expect(journal.entries.map((e) => e.tag)).toContain('0002_ensure_profiles_schema');
  });
});
