import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.ts';

let cachedDb: ReturnType<typeof drizzle<typeof schema>> | null = null;
let cachedClient: ReturnType<typeof postgres> | null = null;

export function getMissingDatabaseEnvVars(): string[] {
  const missing: string[] = [];
  if (!process.env.DATABASE_URL || process.env.DATABASE_URL.includes('[YOUR-DATABASE-PASSWORD]')) {
    missing.push('DATABASE_URL');
  }
  return missing;
}

export function isDatabaseConfigured(): boolean {
  return getMissingDatabaseEnvVars().length === 0;
}

export function getDb() {
  const missing = getMissingDatabaseEnvVars();
  if (missing.length > 0) {
    throw new Error(
      `Database not configured. Missing or incomplete environment variable: ${missing.join(', ')}. ` +
        `Set DATABASE_URL to your Supabase PostgreSQL connection string (with your database password) in AI Studio Secrets or .env.`,
    );
  }

  if (!cachedDb) {
    const connectionString = process.env.DATABASE_URL!;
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
