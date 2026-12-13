import 'dotenv/config';
import pg, { Pool } from 'pg';

pg.types.setTypeParser(1700, (value) => Number(value));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

if (!testDatabaseUrl) {
  throw new Error('TEST_DATABASE_URL is required for authentication integration tests');
}

process.env.DATABASE_URL = testDatabaseUrl;

export const testPool = new Pool({ connectionString: testDatabaseUrl });

const quoteIdentifier = (identifier: string): string => `"${identifier.replaceAll('"', '""')}"`;

export async function findEmailTables(): Promise<string[]> {
  const result = await testPool.query<{ table_name: string }>(
    `SELECT table_name
     FROM information_schema.columns
     WHERE table_schema = 'public' AND column_name = 'email'
     GROUP BY table_name`,
  );

  return result.rows.map((row) => row.table_name);
}

export async function cleanupAuthTestData(): Promise<void> {
  const tableNames = await findEmailTables();

  for (const tableName of tableNames) {
    await testPool.query(`TRUNCATE TABLE ${quoteIdentifier(tableName)} CASCADE`);
  }
}

export async function cleanupEventTestData(): Promise<void> {
  const result = await testPool.query<{ exists: boolean }>(
    `SELECT to_regclass('public.events') IS NOT NULL AS exists`,
  );

  if (result.rows[0]?.exists) {
    await testPool.query('TRUNCATE TABLE "events" CASCADE');
  }
}

export async function cleanupBookingTestData(): Promise<void> {
  const result = await testPool.query<{ exists: boolean }>(
    `SELECT to_regclass('public.bookings') IS NOT NULL AS exists`,
  );

  if (result.rows[0]?.exists) {
    await testPool.query('TRUNCATE TABLE "bookings" CASCADE');
  }
}
