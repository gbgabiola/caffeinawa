import { Client } from 'pg';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildResetSql, baselineSql } from '../prisma/reset-plan.js';
import { assertTestDatabaseEnvironment } from './database-environment.js';

describe('Coordinated catalog reset', () => {
  let client: Client;
  beforeAll(async () => {
    assertTestDatabaseEnvironment();
    client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
  });
  afterAll(async () => {
    await client?.end();
  });
  it('retains exact admin credentials/site settings, removes customer data and seeds all menu choices', async () => {
    await client.query('BEGIN');
    try {
      const admin = randomUUID(),
        customer = randomUUID();
      await client.query(
        `INSERT INTO "Customer" (id,name,email,"passwordHash",role) VALUES ($1,'Reset admin',$2,'synthetic-preserved-hash','ADMIN'),($3,'Reset customer',$4,NULL,'CUSTOMER')`,
        [admin, `${admin}@example.test`, customer, `${customer}@example.test`],
      );
      await client.query(
        `UPDATE "Customer" SET "emailVerifiedAt"='2026-01-01T00:00:00Z' WHERE id=$1`,
        [admin],
      );
      await client.query(
        `INSERT INTO "PasswordReset" ("customerId",email,"requestedAt","windowStartedAt") VALUES ($1,$2,now(),now())`,
        [admin, `${admin}@example.test`],
      );
      await client.query(
        `UPDATE "SiteSettings" SET location='Preserved location',revision=7,"instagramUrl"='https://instagram.com/caffeinawa' WHERE id='main'`,
      );
      await client.query(
        buildResetSql(
          decodeURIComponent(
            new URL(process.env.DATABASE_URL!).pathname.slice(1),
          ),
        ),
      );
      expect(
        (
          await client.query(
            'SELECT "passwordHash" FROM "Customer" WHERE id=$1',
            [admin],
          )
        ).rows[0].passwordHash,
      ).toBe('synthetic-preserved-hash');
      expect(
        (
          await client.query(
            'SELECT "emailVerifiedAt"::text AS "emailVerifiedAt" FROM "Customer" WHERE id=$1',
            [admin],
          )
        ).rows[0].emailVerifiedAt,
      ).toBe('2026-01-01 00:00:00');
      for (const table of ['EmailVerification', 'PasswordReset'])
        expect(
          (await client.query(`SELECT count(*)::int AS count FROM "${table}"`))
            .rows[0].count,
        ).toBe(0);
      expect(
        (
          await client.query(
            'SELECT count(*)::int AS count FROM "Customer" WHERE id=$1',
            [customer],
          )
        ).rows[0].count,
      ).toBe(0);
      expect(
        (
          await client.query(
            `SELECT location,revision FROM "SiteSettings" WHERE id='main'`,
          )
        ).rows[0],
      ).toEqual({ location: 'Preserved location', revision: 7 });
      const rows = (
        await client.query(
          'SELECT name,category,options,"imageUrl" FROM "Coffee"',
        )
      ).rows;
      expect(rows).toHaveLength(13);
      expect(rows.filter((r) => r.category === 'coffee')).toHaveLength(7);
      expect(rows.filter((r) => r.category === 'matcha')).toHaveLength(3);
      for (const row of rows) {
        expect(row.options.temperatures).toEqual(
          ['Strawberry Delight', 'Mango Delight'].includes(row.name)
            ? ['cold']
            : ['hot', 'cold'],
        );
        expect(
          row.options.addOns.map((a: { price: number }) => a.price),
        ).toEqual(row.category === 'non_coffee' ? [] : [45, 25, 30]);
        expect(row.imageUrl).toContain('res.cloudinary.com/gbgabiola/');
      }
      expect(
        (await client.query('SELECT "acceptingOrders" FROM "StoreSettings"'))
          .rows[0].acceptingOrders,
      ).toBe(false);
      expect(
        (
          await client.query(
            'SELECT count(*)::int AS count FROM "_prisma_migrations"',
          )
        ).rows[0].count,
      ).toBe(6);
    } finally {
      await client.query('ROLLBACK');
    }
  });
  it('rolls back the entire schema/data reset if the baseline fails', async () => {
    await client.query('BEGIN');
    try {
      const before = (
        await client.query('SELECT count(*)::int AS count FROM "Customer"')
      ).rows;
      await client.query('SAVEPOINT reset_attempt');
      await expect(
        client.query(
          buildResetSql(
            decodeURIComponent(
              new URL(process.env.DATABASE_URL!).pathname.slice(1),
            ),
            baselineSql() + '\nSELECT nonexistent_catalog_reset_function();',
          ),
        ),
      ).rejects.toThrow();
      await client.query('ROLLBACK TO SAVEPOINT reset_attempt');
      expect(
        (await client.query('SELECT count(*)::int AS count FROM "Customer"'))
          .rows,
      ).toEqual(before);
      expect(
        (
          await client.query(
            'SELECT count(*)::int AS count FROM "_prisma_migrations"',
          )
        ).rows[0].count,
      ).toBeGreaterThan(0);
    } finally {
      await client.query('ROLLBACK');
    }
  });
});
