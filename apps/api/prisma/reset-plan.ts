import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { catalogData, readCatalog } from './catalog.js';
export const BASELINE_NAME = '20261130000000_baseline';
export const baselineSql = () =>
  readFileSync(
    new URL(`./migrations/${BASELINE_NAME}/migration.sql`, import.meta.url),
    'utf8',
  );
const literal = (value: string) => "'" + value.replaceAll("'", "''") + "'";
const tables = [
  'PasswordReset',
  'EmailVerification',
  'PayMongoCheckoutAttempt',
  'CheckoutRequest',
  'PaymentReconciliationIssue',
  'Payment',
  'OrderItem',
  'Order',
  'CartItem',
  'Cart',
  'Coffee',
  'Customer',
  'StoreSettings',
  'GcashSettings',
  'SiteSettings',
  '_prisma_migrations',
];
const enums = [
  'CoffeeCategory',
  'OrderStatus',
  'CustomerRole',
  'PaymentProvider',
  'PaymentStatus',
  'PaymentIssueReason',
  'PaymentIssueStatus',
  'CheckoutRequestStatus',
];
export function buildResetSql(
  expectedDatabase: string,
  sql = baselineSql(),
): string {
  if (!['caffeinawa', 'caffeinawa_test'].includes(expectedDatabase))
    throw new Error('Unapproved reset database.');
  const catalog = readCatalog().map(catalogData);
  const migrations = readdirSync(new URL('./migrations/', import.meta.url), {
    withFileTypes: true,
  })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .map((name) => ({
      name,
      sql:
        name === BASELINE_NAME
          ? sql
          : readFileSync(
              new URL(`./migrations/${name}/migration.sql`, import.meta.url),
              'utf8',
            ),
    }));
  return `DO $catalog_reset$
DECLARE admins jsonb; settings jsonb; relation text;
BEGIN
 IF current_database() <> ${literal(expectedDatabase)} THEN RAISE EXCEPTION 'Reset target mismatch'; END IF;
 PERFORM set_config('search_path','public,pg_catalog',true);
 PERFORM pg_advisory_xact_lock(hashtext('caffeinawa-catalog-reset'));
 IF EXISTS(SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename NOT IN (${tables.map(literal).join(',')})) THEN RAISE EXCEPTION 'Unexpected tables; reset refused'; END IF;
 FOR relation IN SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename LOOP
  EXECUTE format('LOCK TABLE public.%I IN ACCESS EXCLUSIVE MODE',relation);
 END LOOP;
 IF to_regclass('public."Customer"') IS NOT NULL THEN SELECT jsonb_agg(to_jsonb(c) ORDER BY id) INTO admins FROM "Customer" c WHERE role='ADMIN'; END IF;
 IF to_regclass('public."SiteSettings"') IS NOT NULL THEN SELECT jsonb_agg(to_jsonb(s) ORDER BY id) INTO settings FROM "SiteSettings" s; END IF;
 ${tables.map((t) => `DROP TABLE IF EXISTS public."${t}" CASCADE;`).join('\n')}
 ${enums.map((t) => `DROP TYPE IF EXISTS public."${t}";`).join('\n')}
 ${migrations.map((migration) => `EXECUTE ${literal(migration.sql)};`).join('\n')}
 IF admins IS NOT NULL THEN INSERT INTO "Customer" SELECT * FROM jsonb_populate_recordset(NULL::"Customer",admins); END IF;
 IF settings IS NOT NULL THEN DELETE FROM "SiteSettings"; INSERT INTO "SiteSettings" SELECT * FROM jsonb_populate_recordset(NULL::"SiteSettings",settings); END IF;
 INSERT INTO "Coffee" ("id","name","description","category","price","available","options","imageUrl","imagePublicId","createdAt","updatedAt")
 SELECT "id","name","description","category","price","available","options","imageUrl","imagePublicId",CURRENT_TIMESTAMP,CURRENT_TIMESTAMP
 FROM jsonb_populate_recordset(NULL::"Coffee",${literal(JSON.stringify(catalog))}::jsonb);
 CREATE TABLE "_prisma_migrations" (id varchar(36) PRIMARY KEY,checksum varchar(64) NOT NULL,finished_at timestamptz,migration_name varchar(255) NOT NULL,logs text,rolled_back_at timestamptz,started_at timestamptz NOT NULL DEFAULT now(),applied_steps_count integer NOT NULL DEFAULT 0);
 ${migrations.map((migration) => `INSERT INTO "_prisma_migrations" (id,checksum,finished_at,migration_name,applied_steps_count) VALUES (gen_random_uuid()::text,${literal(createHash('sha256').update(migration.sql).digest('hex'))},now(),${literal(migration.name)},1);`).join('\n')}
 IF admins IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(c) ORDER BY id) FROM "Customer" c WHERE role='ADMIN') THEN RAISE EXCEPTION 'Admin preservation failed'; END IF;
 IF settings IS NOT NULL AND settings IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(s) ORDER BY id) FROM "SiteSettings" s) THEN RAISE EXCEPTION 'Site settings preservation failed'; END IF;
END $catalog_reset$;`;
}
