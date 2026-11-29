import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";
import pg from "pg";
import { SignJWT } from "jose";
import { createApp } from "../src/index";
import net from "node:net";
import { WebSocket, WebSocketServer } from "ws";
import { neonConfig } from "@neondatabase/serverless";
import { sql, eq } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/pg-core";
import { assertTestDatabase, usingDatabase } from "../src/database";
import { Commerce, type CheckoutInput, type Provider } from "../src/commerce";
import * as schema from "../src/schema";

assertTestDatabase(process.env.DATABASE_URL, process.env.TEST_DATABASE_URL);
const url = process.env.DATABASE_URL!,
  parsed = new URL(url);
// This raw protocol bridge is loopback-only and restricted to the guarded test DB.
// Deployed tests must use Neon's real WebSocket endpoint instead.
const local = ["localhost", "127.0.0.1"].includes(parsed.hostname);
const direct = new pg.Pool({ connectionString: url, max: 3 });
let bridge: WebSocketServer | undefined;
const sockets = new Set<net.Socket>();
let store: { acceptingOrders: boolean; updatedAt: Date };
const customerIds: string[] = [],
  coffeeIds: string[] = [],
  events: string[] = [];
let customerId: string, coffeeId: string;
const uuid = () => crypto.randomUUID();
const provider: Provider = {
  create: vi.fn(async (body) => ({
    id: "cs_" + JSON.parse(body).orderId,
    url: "https://checkout.example.test/session",
  })),
  retrieve: vi.fn(),
};
const run = <T>(fn: (c: Commerce) => Promise<T>, enabled = true) =>
  usingDatabase(url, url, (db) => fn(new Commerce(db, provider, enabled)));
const query = (text: string, values: unknown[] = []) =>
  direct.query(text, values);
const input = (
  revision = 0,
  key = uuid(),
  paymentProvider: "cash" | "paymongo" = "cash",
): CheckoutInput => ({
  cartRevision: revision,
  idempotencyKey: key,
  paymentProvider,
});
async function fixture() {
  customerId = uuid();
  coffeeId = uuid();
  customerIds.push(customerId);
  coffeeIds.push(coffeeId);
  await query('INSERT INTO "Customer" (id,name,email) VALUES ($1,$2,$3)', [
    customerId,
    "Synthetic fixture",
    customerId + "@example.test",
  ]);
  await query(
    'INSERT INTO "Coffee" (id,name,description,category,price,"updatedAt") VALUES ($1,$2,$3,$4,$5,NOW())',
    [coffeeId, "Fixture coffee", "Synthetic only", "espresso", "0.10"],
  );
  await query(
    'INSERT INTO "Cart" (id,"customerId","updatedAt") VALUES ($1,$2,NOW())',
    [uuid(), customerId],
  );
}
async function add(n = 3) {
  return run((c) => c.add(customerId, coffeeId, n));
}
async function paymongo() {
  await add();
  const result = await run((c) =>
    c.checkout(customerId, input(1, uuid(), "paymongo")),
  );
  const rows = await query('SELECT * FROM "Payment" WHERE "orderId"=$1', [
    (result as { order: { id: string } }).order.id,
  ]);
  return rows.rows[0];
}
function details(p: Record<string, any>, amount = 30, currency = "PHP") {
  const event = "evt_" + uuid();
  events.push(event);
  return {
    providerEventId: event,
    checkoutSessionId: p.checkoutSessionId,
    referenceNumber: p.orderId,
    amountCents: amount,
    currency,
  };
}

beforeAll(async () => {
  if (local) {
    bridge = new WebSocketServer({ host: "127.0.0.1", port: 0 });
    await new Promise<void>((resolve) => bridge!.once("listening", resolve));
    bridge.on("connection", (ws) => {
      const socket = net.connect({
        host: parsed.hostname,
        port: Number(parsed.port) || 5432,
      });
      socket.setNoDelay(true);
      sockets.add(socket);
      ws.on("message", (data) => socket.write(Buffer.from(data as Buffer)));
      socket.on("data", (data) => {
        if (ws.readyState === WebSocket.OPEN) ws.send(data);
      });
      socket.on("error", () => ws.close());
      socket.on("close", () => {
        sockets.delete(socket);
        ws.close();
      });
      ws.on("close", () => socket.destroy());
      ws.on("error", () => socket.destroy());
    });
    const address = bridge.address();
    if (typeof address === "string" || !address) throw new Error("No proxy");
    neonConfig.wsProxy = () => `127.0.0.1:${address.port}`;
    neonConfig.useSecureWebSocket = false;
    neonConfig.forceDisablePgSSL = true;
    neonConfig.pipelineConnect = false;
  }
  neonConfig.webSocketConstructor = WebSocket;
  const r = await query(
    'SELECT "acceptingOrders","updatedAt" FROM "StoreSettings" WHERE id=$1',
    ["main"],
  );
  store = r.rows[0];
  if (!store) throw new Error("Apply existing Prisma test migrations first");
}, 20000);
beforeEach(async () => {
  vi.clearAllMocks();
  await query('UPDATE "StoreSettings" SET "acceptingOrders"=true WHERE id=$1', [
    "main",
  ]);
  await fixture();
});
afterAll(async () => {
  try {
    if (customerIds.length) {
      await query(
        'DELETE FROM "PaymentReconciliationIssue" WHERE "providerEventId"=ANY($1::text[])',
        [events],
      );
      await query(
        'DELETE FROM "CheckoutRequest" WHERE "customerId"=ANY($1::text[])',
        [customerIds],
      );
      await query(
        'DELETE FROM "Payment" WHERE "orderId" IN (SELECT id FROM "Order" WHERE "customerId"=ANY($1::text[]))',
        [customerIds],
      );
      await query(
        'DELETE FROM "OrderItem" WHERE "orderId" IN (SELECT id FROM "Order" WHERE "customerId"=ANY($1::text[]))',
        [customerIds],
      );
      await query('DELETE FROM "Order" WHERE "customerId"=ANY($1::text[])', [
        customerIds,
      ]);
      await query('DELETE FROM "Customer" WHERE id=ANY($1::text[])', [
        customerIds,
      ]);
      await query('DELETE FROM "Coffee" WHERE id=ANY($1::text[])', [coffeeIds]);
    }
    if (store)
      await query(
        'UPDATE "StoreSettings" SET "acceptingOrders"=$1,"updatedAt"=$2 WHERE id=$3',
        [store.acceptingOrders, store.updatedAt, "main"],
      );
  } finally {
    await direct.end();
    if (bridge) {
      for (const client of bridge.clients) client.terminate();
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((resolve) => bridge!.close(() => resolve()));
    }
  }
}, 20000);

describe("Drizzle commerce over Neon WebSocket transport", () => {
  test("maps all application columns, enum values, indexes and foreign keys without DDL", async () => {
    for (const table of Object.values(schema)) {
      if (typeof table === "function") continue;
      const config = getTableConfig(table as typeof schema.customer);
      const columns = await query(
        "SELECT column_name,data_type,udt_name,is_nullable,numeric_precision,numeric_scale FROM information_schema.columns WHERE table_schema=$1 AND table_name=$2",
        ["public", config.name],
      );
      expect(config.columns.map((c) => c.name).sort()).toEqual(
        columns.rows.map((c) => c.column_name).sort(),
      );
      for (const col of config.columns) {
        const actual = columns.rows.find((c) => c.column_name === col.name);
        expect(actual.is_nullable).toBe(col.notNull ? "NO" : "YES");
        if (col.getSQLType() === "numeric(65, 30)") {
          expect(actual.numeric_precision).toBe(65);
          expect(actual.numeric_scale).toBe(30);
        }
      }
      const indexes = await query(
        "SELECT indexname FROM pg_indexes WHERE schemaname=$1 AND tablename=$2",
        ["public", config.name],
      );
      for (const idx of config.indexes)
        expect(indexes.rows.map((i) => i.indexname)).toContain(idx.config.name);
      const fk = await query(
        "SELECT conname FROM pg_constraint WHERE conrelid=($1::regclass) AND contype='f'",
        ['"' + config.name + '"'],
      );
      expect(config.foreignKeys.length).toBe(fk.rowCount);
      const checks = await query(
        "SELECT conname FROM pg_constraint WHERE conrelid=($1::regclass) AND contype='c'",
        ['"' + config.name + '"'],
      );
      expect(config.checks.map((c) => c.name).sort()).toEqual(
        checks.rows.map((c) => c.conname).sort(),
      );
    }
    for (const e of Object.values(schema)) {
      if (typeof e !== "function") continue;
      const values = await query(
        "SELECT enumlabel FROM pg_enum JOIN pg_type ON pg_type.oid=enumtypid WHERE typname=$1 ORDER BY enumsortorder",
        [e.enumName],
      );
      expect(values.rows.map((r) => r.enumlabel)).toEqual(e.enumValues);
    }
  });
  test("interactive rollback releases client and subsequent requests succeed", async () => {
    await expect(
      usingDatabase(url, url, (db) =>
        db.transaction(async (tx) => {
          await tx
            .update(schema.coffee)
            .set({ name: "Rollback" })
            .where(eq(schema.coffee.id, coffeeId));
          throw new Error("rollback");
        }),
      ),
    ).rejects.toThrow("rollback");
    expect(
      (await query('SELECT name FROM "Coffee" WHERE id=$1', [coffeeId])).rows[0]
        .name,
    ).toBe("Fixture coffee");
    for (let i = 0; i < 5; i++)
      await usingDatabase(url, url, (db) => db.execute(sql`select 1`));
    expect(sockets.size).toBeLessThanOrEqual(1);
  });
  test("concurrent adds enforce accumulated quantity limit", async () => {
    await add(98);
    const results = await Promise.allSettled([add(1), add(1)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(
      (
        await query('SELECT quantity FROM "CartItem" WHERE "coffeeId"=$1', [
          coffeeId,
        ])
      ).rows[0].quantity,
    ).toBe(99);
  });
  test("same-key concurrent checkout creates one exact-price order/payment and replay", async () => {
    await add();
    const x = input(1);
    const results = await Promise.all([
      run((c) => c.checkout(customerId, x)),
      run((c) => c.checkout(customerId, x)),
    ]);
    expect(results.filter((r) => "checkoutReplayed" in r)).toHaveLength(1);
    const rows = await query(
      'SELECT id,total FROM "Order" WHERE "customerId"=$1',
      [customerId],
    );
    expect(rows.rowCount).toBe(1);
    expect(Number(rows.rows[0].total)).toBe(0.3);
    expect(
      (
        await query('SELECT id FROM "Payment" WHERE "orderId"=$1', [
          rows.rows[0].id,
        ])
      ).rowCount,
    ).toBe(1);
  });
  test("different-key concurrent checkout creates one order", async () => {
    await add();
    const results = await Promise.allSettled([
      run((c) => c.checkout(customerId, input(1))),
      run((c) => c.checkout(customerId, input(1))),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(
      (
        await query('SELECT id FROM "Order" WHERE "customerId"=$1', [
          customerId,
        ])
      ).rowCount,
    ).toBe(1);
  });
  test("replay survives closed store and changed cart, mismatched key does not", async () => {
    await add();
    const x = input(1);
    const o = await run((c) => c.checkout(customerId, x));
    await query(
      'UPDATE "StoreSettings" SET "acceptingOrders"=false WHERE id=$1',
      ["main"],
    );
    await add();
    const replay = await run((c) => c.checkout(customerId, x));
    expect(replay).toMatchObject({
      checkoutReplayed: true,
      order: { id: (o as { id: string }).id },
    });
    await expect(
      run((c) => c.checkout(customerId, { ...x, cartRevision: 2 })),
    ).rejects.toMatchObject({ code: "CHECKOUT_KEY_REUSED" });
  });
  test("recovery creates tombstone and refuses late creation", async () => {
    const x = input();
    expect(await run((c) => c.recover(customerId, x))).toEqual({
      checkoutNotCreated: true,
    });
    await expect(run((c) => c.checkout(customerId, x))).rejects.toMatchObject({
      code: "CHECKOUT_REQUEST_CLOSED",
    });
  });
  test("recovery racing checkout yields either original order or durable tombstone", async () => {
    await add();
    const x = input(1);
    const results = await Promise.allSettled([
      run((c) => c.checkout(customerId, x)),
      run((c) => c.recover(customerId, x)),
    ]);
    const rows = await query(
      'SELECT status,"orderId" FROM "CheckoutRequest" WHERE "customerId"=$1',
      [customerId],
    );
    expect(["COMPLETED", "CANCELLED"]).toContain(rows.rows[0].status);
    expect(
      (
        await query('SELECT id FROM "Order" WHERE "customerId"=$1', [
          customerId,
        ])
      ).rowCount,
    ).toBe(rows.rows[0].status === "COMPLETED" ? 1 : 0);
    expect(results[1].status).toBe("fulfilled");
  });
  test("closed ordering, stale revision, unavailable and invalid legacy quantity roll back", async () => {
    await add();
    await query(
      'UPDATE "StoreSettings" SET "acceptingOrders"=false WHERE id=$1',
      ["main"],
    );
    await expect(
      run((c) => c.checkout(customerId, input(1))),
    ).rejects.toMatchObject({ code: "ORDERING_CLOSED" });
    await query(
      'UPDATE "StoreSettings" SET "acceptingOrders"=true WHERE id=$1',
      ["main"],
    );
    await expect(
      run((c) => c.checkout(customerId, input(0))),
    ).rejects.toMatchObject({ code: "CART_CHANGED" });
    await query('UPDATE "Coffee" SET available=false WHERE id=$1', [coffeeId]);
    await expect(
      run((c) => c.checkout(customerId, input(1))),
    ).rejects.toMatchObject({ code: "COFFEE_UNAVAILABLE" });
    await query('UPDATE "Coffee" SET available=true WHERE id=$1', [coffeeId]);
    await query('UPDATE "CartItem" SET quantity=100 WHERE "coffeeId"=$1', [
      coffeeId,
    ]);
    await expect(
      run((c) => c.checkout(customerId, input(1))),
    ).rejects.toMatchObject({ code: "INVALID_QUANTITY" });
    expect(
      (
        await query('SELECT id FROM "Order" WHERE "customerId"=$1', [
          customerId,
        ])
      ).rowCount,
    ).toBe(0);
    expect(
      (
        await query('SELECT * FROM "CheckoutRequest" WHERE "customerId"=$1', [
          customerId,
        ])
      ).rowCount,
    ).toBe(0);
  });
  test("store close waits for shared checkout lock", async () => {
    let unlock!: () => void, acquired!: () => void;
    const ready = new Promise<void>((r) => (acquired = r)),
      release = new Promise<void>((r) => (unlock = r));
    const locking = usingDatabase(url, url, (db) =>
      db.transaction(async (tx) => {
        await tx
          .select()
          .from(schema.storeSettings)
          .where(eq(schema.storeSettings.id, "main"))
          .for("share");
        acquired();
        await release;
      }),
    );
    await ready;
    let closed = false;
    const closing = query(
      'UPDATE "StoreSettings" SET "acceptingOrders"=false WHERE id=$1',
      ["main"],
    ).then(() => (closed = true));
    await new Promise((r) => setTimeout(r, 40));
    expect(closed).toBe(false);
    unlock();
    await locking;
    await closing;
    expect(closed).toBe(true);
  });
  test("concurrent cash settlement preserves winning timestamp and progressed order", async () => {
    await add();
    const o = (await run((c) => c.checkout(customerId, input(1)))) as {
      id: string;
    };
    const p = (
      await query('SELECT id FROM "Payment" WHERE "orderId"=$1', [o.id])
    ).rows[0];
    const paid = await Promise.all([
      run((c) => c.cashPaid(p.id)),
      run((c) => c.cashPaid(p.id)),
    ]);
    expect(paid[0].paidAt).toEqual(paid[1].paidAt);
    await query('UPDATE "Order" SET status=$1 WHERE id=$2', ["READY", o.id]);
    expect((await run((c) => c.cashPaid(p.id))).paidAt).toEqual(paid[0].paidAt);
    expect(
      (await query('SELECT status FROM "Order" WHERE id=$1', [o.id])).rows[0]
        .status,
    ).toBe("READY");
  });
  test("cancelled cash settlement rolls back payment claim", async () => {
    await add();
    const o = (await run((c) => c.checkout(customerId, input(1)))) as {
      id: string;
    };
    await query('UPDATE "Order" SET status=$1 WHERE id=$2', [
      "CANCELLED",
      o.id,
    ]);
    const p = (
      await query('SELECT id FROM "Payment" WHERE "orderId"=$1', [o.id])
    ).rows[0];
    await expect(run((c) => c.cashPaid(p.id))).rejects.toMatchObject({
      code: "INVALID_ORDER_STATUS",
    });
    expect(
      (await query('SELECT status FROM "Payment" WHERE id=$1', [p.id])).rows[0]
        .status,
    ).toBe("PENDING");
  });
  test("provider failure happens after commit and never repeats creation", async () => {
    vi.mocked(provider.create).mockRejectedValueOnce(
      new Error("ambiguous timeout"),
    );
    await add();
    const x = input(1, uuid(), "paymongo");
    await expect(run((c) => c.checkout(customerId, x))).rejects.toMatchObject({
      code: "PAYMENT_CHECKOUT_UNAVAILABLE",
    });
    const o = (
      await query('SELECT id FROM "Order" WHERE "customerId"=$1', [customerId])
    ).rows[0];
    expect(o).toBeTruthy();
    await expect(run((c) => c.resume(customerId, o.id))).rejects.toMatchObject({
      code: "PAYMENT_REVIEW_REQUIRED",
    });
    expect(provider.create).toHaveBeenCalledTimes(1);
    expect(await run((c) => c.checkout(customerId, x))).toMatchObject({
      checkoutReplayed: true,
    });
  });
  test("provider can observe committed order and a released cart lock", async () => {
    vi.mocked(provider.create).mockImplementationOnce(async (body) => {
      const o = JSON.parse(body);
      expect(
        (await query('SELECT id FROM "Order" WHERE id=$1', [o.orderId]))
          .rowCount,
      ).toBe(1);
      await query('UPDATE "Cart" SET revision=revision WHERE "customerId"=$1', [
        customerId,
      ]);
      return {
        id: "cs_" + o.orderId,
        url: "https://checkout.example.test/session",
      };
    });
    await paymongo();
  });
  test("duplicate/concurrent paid events preserve settlement timestamp even while closed", async () => {
    const p = await paymongo();
    await query(
      'UPDATE "StoreSettings" SET "acceptingOrders"=false WHERE id=$1',
      ["main"],
    );
    const d = details(p);
    const results = await Promise.all([
      run((c) => c.settle(d)),
      run((c) => c.settle(d)),
    ]);
    expect(results[0].paidAt).toEqual(results[1].paidAt);
    expect(
      (await query('SELECT status FROM "Order" WHERE id=$1', [p.orderId]))
        .rows[0].status,
    ).toBe("CONFIRMED");
  });
  test.each([
    [31, "PHP"],
    [30, "USD"],
  ])(
    "wrong amount/currency never settles (%s %s)",
    async (amount, currency) => {
      const p = await paymongo();
      const d = details(p, amount, currency);
      await expect(run((c) => c.settle(d))).rejects.toMatchObject({
        code: "PAYMENT_DETAILS_MISMATCH",
      });
      expect(
        (await query('SELECT status FROM "Payment" WHERE id=$1', [p.id]))
          .rows[0].status,
      ).toBe("PENDING");
      expect(
        (
          await query(
            'SELECT id FROM "PaymentReconciliationIssue" WHERE "providerEventId"=$1',
            [d.providerEventId],
          )
        ).rowCount,
      ).toBe(1);
    },
  );
  test("cancelled PayMongo order remains unpaid and reconciliation survives rollback", async () => {
    const p = await paymongo();
    await query('UPDATE "Order" SET status=$1 WHERE id=$2', [
      "CANCELLED",
      p.orderId,
    ]);
    const d = details(p);
    await expect(run((c) => c.settle(d))).rejects.toMatchObject({
      code: "INVALID_ORDER_STATUS",
    });
    expect(
      (await query('SELECT status FROM "Payment" WHERE id=$1', [p.id])).rows[0]
        .status,
    ).toBe("PENDING");
    expect(
      (
        await query(
          'SELECT id FROM "PaymentReconciliationIssue" WHERE "providerEventId"=$1',
          [d.providerEventId],
        )
      ).rowCount,
    ).toBe(1);
  });
  test("new PayMongo disabled before writes; existing completed key replays", async () => {
    await add();
    await expect(
      run((c) => c.checkout(customerId, input(1, uuid(), "paymongo")), false),
    ).rejects.toMatchObject({ code: "PAYMONGO_DISABLED" });
    const x = input(1, uuid(), "paymongo");
    await run((c) => c.checkout(customerId, x));
    expect(await run((c) => c.checkout(customerId, x), false)).toMatchObject({
      checkoutReplayed: true,
    });
  });
  test("resume retrieves an existing session, rejects a wrong owner and never recreates it", async () => {
    const p = await paymongo();
    vi.mocked(provider.retrieve).mockResolvedValue({
      id: p.checkoutSessionId,
      orderId: p.orderId,
      amount: "0.30",
      currency: "PHP",
      state: "unpaid",
      active: true,
      url: "https://checkout.example.test/session",
    });
    await expect(run((c) => c.resume(uuid(), p.orderId))).rejects.toMatchObject(
      { code: "ORDER_MISSING" },
    );
    expect(await run((c) => c.resume(customerId, p.orderId))).toMatchObject({
      status: "ready",
    });
    vi.mocked(provider.retrieve).mockResolvedValue({
      id: p.checkoutSessionId,
      orderId: p.orderId,
      amount: "0.30",
      currency: "PHP",
      state: "paid",
      active: true,
      url: "https://checkout.example.test/session",
    });
    expect(await run((c) => c.resume(customerId, p.orderId))).toMatchObject({
      status: "awaiting_confirmation",
    });
    vi.mocked(provider.retrieve).mockResolvedValue({
      id: p.checkoutSessionId,
      orderId: p.orderId,
      amount: "0.30",
      currency: "PHP",
      state: "unpaid",
      active: false,
      url: "https://checkout.example.test/session",
    });
    expect(await run((c) => c.resume(customerId, p.orderId))).toMatchObject({
      status: "unavailable",
    });
    expect(provider.create).toHaveBeenCalledTimes(1);
  });
  test("concurrent resumes claim a never-started creation once", async () => {
    await add();
    // Model a process stopping after commit, before the first provider POST.
    const orderId = uuid(),
      paymentId = uuid();
    await query(
      'INSERT INTO "Order" (id,"customerId",total) VALUES ($1,$2,$3)',
      [orderId, customerId, "0.30"],
    );
    await query(
      'INSERT INTO "Payment" (id,"orderId",provider,amount,"updatedAt") VALUES ($1,$2,$3,$4,NOW())',
      [paymentId, orderId, "PAYMONGO", "0.30"],
    );
    await query(
      'INSERT INTO "PayMongoCheckoutAttempt" ("paymentId","requestBody","scopeHash") VALUES ($1,$2,$3)',
      [paymentId, JSON.stringify({ orderId, amount: "0.30" }), "synthetic"],
    );
    vi.mocked(provider.retrieve).mockResolvedValue({
      id: "cs_" + orderId,
      orderId,
      amount: "0.30",
      currency: "PHP",
      state: "unpaid",
      active: true,
      url: "https://checkout.example.test/session",
    });
    const results = await Promise.allSettled([
      run((c) => c.resume(customerId, orderId)),
      run((c) => c.resume(customerId, orderId)),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(provider.create).toHaveBeenCalledTimes(1);
  });

  test("HTTP order and cash-payment responses preserve current public contracts", async () => {
    await add();
    const o = (await run((c) => c.checkout(customerId, input(1)))) as {
      id: string;
    };
    const secret =
      "synthetic-contract-secret-1234567890123456789012345678901234567890";
    const jwt = await new SignJWT({
      sub: customerId,
      email: "fixture@example.test",
      role: "ADMIN",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("15m")
      .sign(new TextEncoder().encode(secret));
    const env = {
      LAB_ACCESS_TOKEN: secret,
      JWT_SECRET: secret,
      DATABASE_URL: url,
      TEST_DATABASE_URL: url,
      PAYMONGO_WEBHOOK_SECRET: secret,
    };
    const headers = { "x-lab-access": secret, authorization: "Bearer " + jwt };
    const app = createApp(provider);
    const response = await app.request("/api/orders/" + o.id, { headers }, env);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      id: o.id,
      customerId,
      status: "pending",
      total: 0.3,
      items: [{ coffeeId, quantity: 3, unitPrice: 0.1 }],
    });
    const payment = (
      await query('SELECT id FROM "Payment" WHERE "orderId"=$1', [o.id])
    ).rows[0];
    const paid = await app.request(
      "/api/admin/payments/" + payment.id + "/mark-paid",
      { method: "PATCH", headers },
      env,
    );
    expect(paid.status).toBe(200);
    expect(await paid.json()).toMatchObject({
      id: payment.id,
      orderId: o.id,
      provider: "cash",
      status: "paid",
      amount: 0.3,
      currency: "PHP",
    });
  });
  test("PayMongo creation returns the existing public payment shape", async () => {
    await add();
    const result = await run((c) =>
      c.checkout(customerId, input(1, uuid(), "paymongo")),
    );
    expect(result).toMatchObject({
      order: { customerId, total: 0.3, status: "pending" },
      payment: {
        provider: "paymongo",
        amount: 0.3,
        currency: "PHP",
        status: "pending",
      },
      checkoutUrl: "https://checkout.example.test/session",
    });
  });
});
