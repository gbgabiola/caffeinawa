import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

export function assertTestDatabase(
  databaseUrl: string | undefined,
  testUrl: string | undefined,
): asserts databaseUrl is string {
  if (!databaseUrl || databaseUrl !== testUrl)
    throw new Error("DATABASE_URL must exactly equal TEST_DATABASE_URL");
  let valid = false;
  try {
    const u = new URL(databaseUrl);
    valid =
      ["postgres:", "postgresql:"].includes(u.protocol) &&
      !!u.hostname &&
      decodeURIComponent(u.pathname.slice(1)).toLowerCase().includes("test");
  } catch {
    /* Do not expose URL parser errors. */
  }
  if (!valid)
    throw new Error("A PostgreSQL database name containing test is required");
}
export function connection(databaseUrl: string, testUrl: string) {
  assertTestDatabase(databaseUrl, testUrl);
  const pool = new Pool({
    connectionString: databaseUrl,
    max: 1,
    connectionTimeoutMillis: 5000,
  });
  return { db: drizzle(pool, { schema }), close: () => pool.end() };
}
export type Database = ReturnType<typeof connection>["db"];
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
export async function usingDatabase<T>(
  url: string,
  testUrl: string,
  fn: (db: Database) => Promise<T>,
): Promise<T> {
  const c = connection(url, testUrl);
  try {
    return await fn(c.db);
  } finally {
    await c.close();
  }
}
