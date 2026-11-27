import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.ts';

let cachedDb: ReturnType<typeof drizzle<typeof schema>> | null = null;
let cachedClient: ReturnType<typeof postgres> | null = null;

export function getDatabaseUrl(): string {
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.SUPABASE_DB_URL ||
    ''
  ).trim();
}

export function isDatabasePasswordPlaceholder(): boolean {
  const raw = getDatabaseUrl();
  return (
    raw.includes('[YOUR-DATABASE-PASSWORD]') ||
    raw.includes('YOUR_ACTUAL_PASSWORD')
  );
}

export function getMissingDatabaseEnvVars(): string[] {
  const url = getDatabaseUrl();
  if (!url || isDatabasePasswordPlaceholder()) {
    return ['DATABASE_URL'];
  }
  return [];
}

export function isDatabaseConfigured(): boolean {
  return getMissingDatabaseEnvVars().length === 0;
}

export function getDb() {
  const missing = getMissingDatabaseEnvVars();
  if (missing.length > 0) {
    const hint = isDatabasePasswordPlaceholder()
      ? 'Replace [YOUR-DATABASE-PASSWORD] in DATABASE_URL with your actual Supabase database password.'
      : 'Set DATABASE_URL to your Supabase PostgreSQL Transaction Pooler connection string in Vercel Environment Variables, AI Studio Secrets, or .env.';
    throw new Error(`Database not configured. ${hint}`);
  }

  if (!cachedDb) {
    const connectionString = getDatabaseUrl();
    const isLocal =
      connectionString.includes('localhost') || connectionString.includes('127.0.0.1');
    cachedClient = postgres(connectionString, {
      prepare: false, // Required for Supabase PgBouncer transaction pooling compatibility
      ssl: isLocal ? false : 'require',
      max: 10,
      idle_timeout: 20,
      connect_timeout: 10,
    });
    cachedDb = drizzle(cachedClient, { schema });
  }

  return cachedDb;
}

export async function closeDb() {
  if (cachedClient) {
    await cachedClient.end();
    cachedClient = null;
    cachedDb = null;
  }
}

export { schema };
