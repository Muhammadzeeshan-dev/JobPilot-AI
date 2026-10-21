import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import * as schema from './schema.ts';

/**
 * Returns a typed Drizzle ORM client connected to Neon PostgreSQL.
 * Throws a clear runtime error if DATABASE_URL is unconfigured, preventing build-time crashes.
 */
export function getDb() {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString || connectionString.trim() === '') {
    throw new Error(
      'DATABASE_URL is not set. Please create a database in your Neon console and set DATABASE_URL in .env.local.'
    );
  }

  const sql = neon(connectionString);
  return drizzle(sql, { schema });
}

/**
 * Optional default db instance if DATABASE_URL is present in the runtime environment.
 */
export const db = process.env.DATABASE_URL ? getDb() : null;

export { schema };
