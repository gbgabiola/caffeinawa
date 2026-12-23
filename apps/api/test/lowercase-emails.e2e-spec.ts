import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Client } from 'pg';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';

import { assertTestDatabaseEnvironment } from './database-environment.js';

const migrationSql = readFileSync(
  new URL(
    '../prisma/migrations/20261223000000_lowercase_emails/migration.sql',
    import.meta.url,
  ),
  'utf8',
);

describe('Lowercase email migration (database e2e)', () => {
  let client: Client;

  beforeAll(async () => {
    assertTestDatabaseEnvironment();
    client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
  });
  afterAll(async () => {
    await client?.end();
  });
  beforeEach(() => client.query('BEGIN'));
  afterEach(() => client.query('ROLLBACK'));

  const addCustomer = async (email: string) => {
    const id = randomUUID();
    await client.query(
      'INSERT INTO "Customer" (id,name,email) VALUES ($1,$2,$3)',
      [id, 'Migration Customer', email],
    );
    return id;
  };
  const beforeMigration = () =>
    client.query(
      'ALTER TABLE "Customer" DROP CONSTRAINT "Customer_email_lowercase_check"',
    );

  it('converts saved accounts and pending links', async () => {
    await beforeMigration();
    const tag = randomUUID();
    const id = await addCustomer(`Ana-${tag}@Example.test`);
    await client.query(
      `INSERT INTO "EmailVerification" ("customerId","sourceEmail",email,"requestedAt","windowStartedAt") VALUES ($1,$2,$3,now(),now())`,
      [id, `Ana-${tag}@Example.test`, `New-${tag}@Example.test`],
    );
    await client.query(
      `INSERT INTO "PasswordReset" ("customerId",email,"requestedAt","windowStartedAt") VALUES ($1,$2,now(),now())`,
      [id, `Ana-${tag}@Example.test`],
    );

    await client.query(migrationSql);

    const { rows } = await client.query(
      `SELECT c.email, v."sourceEmail" AS source, v.email AS target, r.email AS reset
       FROM "Customer" c
       JOIN "EmailVerification" v ON v."customerId" = c.id
       JOIN "PasswordReset" r ON r."customerId" = c.id
       WHERE c.id = $1`,
      [id],
    );
    expect(rows).toEqual([
      {
        email: `ana-${tag}@example.test`,
        source: `ana-${tag}@example.test`,
        target: `new-${tag}@example.test`,
        reset: `ana-${tag}@example.test`,
      },
    ]);
  });

  it('refuses to merge accounts that differ only by capitals', async () => {
    await beforeMigration();
    const tag = randomUUID();
    await addCustomer(`ana-${tag}@example.test`);
    await addCustomer(`Ana-${tag}@example.test`);

    await expect(client.query(migrationSql)).rejects.toMatchObject({
      code: '23505',
    });
  });

  it('stops capitals from being saved afterwards', async () => {
    await expect(
      addCustomer(`Ana-${randomUUID()}@example.test`),
    ).rejects.toMatchObject({
      code: '23514',
      constraint: 'Customer_email_lowercase_check',
    });
  });
});
