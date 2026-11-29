import 'dotenv/config';
import { statSync } from 'node:fs';
import { Client } from 'pg';
import { buildResetSql } from '../prisma/reset-plan.js';
const args = process.argv.slice(2);
const arg = (key: string) => args[args.indexOf(key) + 1];
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL required.');
let parsed: URL;
try {
  parsed = new URL(url);
} catch {
  throw new Error('Invalid database configuration.');
}
const database = decodeURIComponent(parsed.pathname.slice(1));
const backup = arg('--backup');
if (
  !['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname) ||
  !['caffeinawa', 'caffeinawa_test'].includes(database) ||
  !args.includes('--confirm-reset') ||
  arg('--confirm-reset') !== database ||
  !args.includes('--backup') ||
  !backup?.endsWith(`${database}.dump.gpg`) ||
  statSync(backup).size < 500
)
  throw new Error(
    'Reset requires an explicit local database confirmation and its encrypted backup.',
  );
if (database.includes('test') && url !== process.env.TEST_DATABASE_URL)
  throw new Error('Test reset requires exact TEST_DATABASE_URL equality.');
const client = new Client({ connectionString: url });
try {
  await client.connect();
  await client.query(buildResetSql(database));
  console.log(
    `Reset ${database}: retained admins/site details, loaded 13 drinks, ordering closed.`,
  );
} catch {
  console.error('Reset failed; its transaction was rolled back.');
  process.exitCode = 1;
} finally {
  await client.end();
}
