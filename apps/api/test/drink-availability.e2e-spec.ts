import { readFileSync } from 'node:fs';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readCatalog } from '../prisma/catalog.js';
import { assertTestDatabaseEnvironment } from './database-environment.js';

describe('Drink availability migration', () => {
  let client: Client;
  beforeAll(async () => {
    assertTestDatabaseEnvironment();
    client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
  });
  afterAll(async () => {
    await client?.end();
  });
  it('updates only current availability while retaining products and prices', async () => {
    await client.query('BEGIN');
    try {
      const products = readCatalog();
      const addOns = products[0].options.addOns;
      for (const product of products) {
        await client.query(
          `INSERT INTO "Coffee" (id,name,description,category,price,available,options,"updatedAt") VALUES ($1,$2,'Preserved description',$3,$4,true,$5::jsonb,now()) ON CONFLICT (id) DO UPDATE SET options=EXCLUDED.options`,
          [
            product.id,
            product.name,
            product.category,
            product.price,
            JSON.stringify({
              ...product.options,
              temperatures: ['hot', 'cold'],
              addOns,
            }),
          ],
        );
      }
      const before = (
        await client.query(
          `SELECT id,name,description,price::text,"imageUrl",available FROM "Coffee" ORDER BY id`,
        )
      ).rows;
      await client.query(
        readFileSync(
          new URL(
            '../prisma/migrations/20261130010000_drink_availability/migration.sql',
            import.meta.url,
          ),
          'utf8',
        ),
      );
      expect(
        (
          await client.query(
            `SELECT id,name,description,price::text,"imageUrl",available FROM "Coffee" ORDER BY id`,
          )
        ).rows,
      ).toEqual(before);
      for (const product of products) {
        const row = (
          await client.query('SELECT options FROM "Coffee" WHERE id=$1', [
            product.id,
          ])
        ).rows[0];
        expect(row.options).toEqual(product.options);
      }
    } finally {
      await client.query('ROLLBACK');
    }
  });
});
