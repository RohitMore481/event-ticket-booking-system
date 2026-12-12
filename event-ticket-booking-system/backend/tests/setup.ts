import 'dotenv/config';
import { Pool } from 'pg';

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
