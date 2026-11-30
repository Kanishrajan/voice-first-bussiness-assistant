export interface ExtractedPostgresError {
  code?: string;
  message: string;
  detail?: string;
  hint?: string;
  schema?: string;
  table?: string;
  column?: string;
  constraint?: string;
}

/**
 * Unwraps Drizzle ORM errors (which store the underlying PostgresError on err.cause)
 * without exposing raw SQL bind parameters or user PII.
 */
export function extractPostgresError(err: unknown): ExtractedPostgresError {
  const visited = new Set<unknown>();
  let current: unknown = err;

  while (current && typeof current === 'object' && !visited.has(current)) {
    visited.add(current);
    const candidate = current as {
      code?: unknown;
      message?: unknown;
      detail?: unknown;
      hint?: unknown;
      schema_name?: unknown;
      schema?: unknown;
      table_name?: unknown;
      table?: unknown;
      column_name?: unknown;
      column?: unknown;
      constraint_name?: unknown;
      constraint?: unknown;
      cause?: unknown;
    };

    if (typeof candidate.code === 'string' && candidate.code.length > 0) {
      return {
        code: candidate.code,
        message: typeof candidate.message === 'string' ? candidate.message : 'Database query error',
        detail: typeof candidate.detail === 'string' ? candidate.detail : undefined,
        hint: typeof candidate.hint === 'string' ? candidate.hint : undefined,
        schema:
          typeof candidate.schema_name === 'string'
            ? candidate.schema_name
            : typeof candidate.schema === 'string'
              ? candidate.schema
              : undefined,
        table:
          typeof candidate.table_name === 'string'
            ? candidate.table_name
            : typeof candidate.table === 'string'
              ? candidate.table
              : undefined,
        column:
          typeof candidate.column_name === 'string'
            ? candidate.column_name
            : typeof candidate.column === 'string'
              ? candidate.column
              : undefined,
        constraint:
          typeof candidate.constraint_name === 'string'
            ? candidate.constraint_name
            : typeof candidate.constraint === 'string'
              ? candidate.constraint
              : undefined,
      };
    }

    if (candidate.cause) {
      current = candidate.cause;
      continue;
    }
    break;
  }

  const rawMessage = err instanceof Error ? err.message : String(err ?? 'Unknown database error');
  // Strip Drizzle "params: ..." tail so PII (emails/names/tokens) is never logged
  const sanitized = rawMessage.split(/\nparams:/i)[0]?.trim() || 'Database error';
  return { message: sanitized };
}

export function formatSafeDatabaseLog(context: string, err: unknown): ExtractedPostgresError {
  const pg = extractPostgresError(err);
  console.error(`[VoiceFirst DB Error] ${context}`, {
    code: pg.code ?? null,
    message: pg.message,
    detail: pg.detail ? pg.detail.replace(/\([^)]*\)=\([^)]*\)/g, '(redacted)=(redacted)') : null,
    hint: pg.hint ?? null,
    table: pg.table ?? null,
    column: pg.column ?? null,
    constraint: pg.constraint ?? null,
  });
  return pg;
}

export function toPublicDatabaseErrorMessage(err: unknown): string {
  const pg = extractPostgresError(err);

  switch (pg.code) {
    case '42P01':
      return `Database table missing (${pg.message}). Apply SQL migrations 0000–0002 to your Supabase PostgreSQL database.`;
    case '42703':
      return `Database column mismatch (${pg.message}). Apply migration 0002_ensure_profiles_schema.sql to sync columns with the Drizzle schema.`;
    case '42501':
      return 'Database Row-Level Security (RLS) policy blocked this operation. Verify authenticated user ID matching or server-side Supabase configuration.';
    case '23502':
      return `Required database column${pg.column ? ` "${pg.column}"` : ''} received a null value. Apply migration 0002_ensure_profiles_schema.sql to ensure defaults.`;
    case '23503':
      return `Database foreign key constraint failed${pg.constraint ? ` (${pg.constraint})` : ''}. Ensure the Supabase Auth user record exists.`;
    case '23505':
      return `Duplicate record conflict${pg.constraint ? ` (${pg.constraint})` : ''}.`;
    case '28P01':
      return 'Database authentication failed. Verify the password in DATABASE_URL.';
    case 'ENOTFOUND':
    case 'ECONNREFUSED':
    case 'ETIMEDOUT':
      return 'Unable to reach the Supabase PostgreSQL host. Verify DATABASE_URL uses the Supabase Transaction Pooler host and port 6543.';
    default:
      return pg.code ? `[${pg.code}] ${pg.message}` : pg.message;
  }
}
