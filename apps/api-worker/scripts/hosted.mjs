import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import { randomUUID, createHmac } from "node:crypto";
import pg from "pg";
import { SignJWT } from "jose";
import { pathToFileURL } from "node:url";
export async function runHosted(env, fetcher = fetch) {
  if (!env.DATABASE_URL || env.DATABASE_URL !== env.TEST_DATABASE_URL)
    throw new Error("Hosted checks require identical test-only database URLs");
  let target;
  try {
    target = new URL(env.DATABASE_URL);
  } catch {
    throw new Error("Invalid hosted test database URL");
  }
  if (decodeURIComponent(target.pathname) !== "/caffeinawa_feasibility_test")
    throw new Error("Hosted checks require the isolated feasibility database");
  const base = new URL(env.WORKER_URL);
  assert.equal(base.protocol, "https:");
  assert(
    base.hostname.startsWith("caffeinawa-feasibility.") &&
      base.hostname.endsWith(".workers.dev"),
  );
  assert.equal(base.pathname, "/");
  const client = new pg.Client({ connectionString: env.TEST_DATABASE_URL });
  const transport =
    fetcher === fetch ? "deployed-worker" : "injected-local-worker";
  const startedAt = new Date().toISOString();
  const samples = [],
    checks = [],
    customers = [],
    coffees = [],
    events = [];
  const secret = env.JWT_SECRET,
    access = env.LAB_ACCESS_TOKEN;
  let savedStore;
  async function check(name, fn) {
    await fn();
    checks.push(name);
    console.log("PASS " + name);
  }
  async function jwt(id, role = "CUSTOMER") {
    return new SignJWT({ sub: id, email: "fixture@example.test", role })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("15m")
      .sign(new TextEncoder().encode(secret));
  }
  async function request(
    path,
    { method = "GET", token, body, raw, signature, lab = true } = {},
  ) {
    const start = performance.now();
    const headers = {
      ...(lab ? { "x-lab-access": access } : {}),
      ...(token ? { authorization: "Bearer " + token } : {}),
      ...(signature ? { "paymongo-signature": signature } : {}),
      ...(body || raw ? { "content-type": "application/json" } : {}),
    };
    const init = {
      method,
      headers,
      redirect: "manual",
      signal: AbortSignal.timeout(30000),
    };
    if (method !== "GET" && method !== "HEAD")
      init.body = raw ?? (body ? JSON.stringify(body) : undefined);
    const response = await fetcher(new URL(path, base), init);
    const data = await response.json().catch(() => null);
    samples.push({
      path: path.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/g, ":id"),
      method,
      status: response.status,
      ms: Math.round(performance.now() - start),
    });
    return { status: response.status, data };
  }
  const q = (sql, args = []) => client.query(sql, args);
  async function fixture() {
    const customer = randomUUID(),
      coffee = randomUUID(),
      cart = randomUUID();
    customers.push(customer);
    coffees.push(coffee);
    await q('INSERT INTO "Customer"(id,name,email) VALUES($1,$2,$3)', [
      customer,
      "Hosted synthetic",
      customer + "@example.test",
    ]);
    await q(
      'INSERT INTO "Coffee"(id,name,description,category,price,"updatedAt") VALUES($1,$2,$3,$4,$5,NOW())',
      [coffee, "Synthetic coffee", "Hosted fixture", "espresso", "0.10"],
    );
    await q(
      'INSERT INTO "Cart"(id,"customerId","updatedAt") VALUES($1,$2,NOW())',
      [cart, customer],
    );
    return {
      customer,
      coffee,
      cart,
      token: await jwt(customer),
      admin: await jwt(customer, "ADMIN"),
    };
  }
  async function fill(f, quantity = 3) {
    await q('DELETE FROM "CartItem" WHERE "cartId"=$1', [f.cart]);
    await q(
      'INSERT INTO "CartItem"(id,"cartId","coffeeId",quantity) VALUES($1,$2,$3,$4)',
      [randomUUID(), f.cart, f.coffee, quantity],
    );
    const r = await q(
      'UPDATE "Cart" SET revision=revision+1 WHERE id=$1 RETURNING revision',
      [f.cart],
    );
    return r.rows[0].revision;
  }
  const checkout = (f, x) =>
    request("/api/customers/" + f.customer + "/cart/checkout", {
      method: "POST",
      token: f.token,
      body: x,
    });
  const x = (revision, provider = "cash") => ({
    cartRevision: revision,
    idempotencyKey: randomUUID(),
    paymentProvider: provider,
  });
  async function payment(orderId) {
    return (await q('SELECT * FROM "Payment" WHERE "orderId"=$1', [orderId]))
      .rows[0];
  }
  function signed(
    p,
    { amount = 30, currency = "PHP", live = false, bad = false } = {},
  ) {
    const event = "evt_lab_" + randomUUID();
    events.push(event);
    const raw = JSON.stringify({
      data: {
        id: event,
        type: "event",
        attributes: {
          type: "checkout_session.payment.paid",
          livemode: live,
          data: {
            id: p.checkoutSessionId,
            type: "checkout_session",
            attributes: {
              reference_number: p.orderId,
              payments: [
                {
                  id: "pay_lab_" + randomUUID(),
                  attributes: { status: "paid", amount, currency },
                },
              ],
            },
          },
        },
      },
    });
    const t = String(Math.floor(Date.now() / 1000)),
      digest = createHmac("sha256", env.PAYMONGO_WEBHOOK_SECRET)
        .update(t + "." + raw)
        .digest("hex");
    return { raw, signature: `t=${t},te=${bad ? "0".repeat(64) : digest}` };
  }
  async function webhook(p, options) {
    const signature = signed(p, options);
    return request("/api/webhooks/paymongo", { method: "POST", ...signature });
  }
  await client.connect();
  try {
    const store = await q(
      'SELECT "acceptingOrders","updatedAt" FROM "StoreSettings" WHERE id=$1',
      ["main"],
    );
    savedStore = store.rows[0];
    assert(savedStore);
    await q('UPDATE "StoreSettings" SET "acceptingOrders"=true WHERE id=$1', [
      "main",
    ]);
    const f = await fixture();
    await check("restricted access and repeated readiness", async () => {
      assert.equal(
        (await request("/api/health/live", { lab: false })).status,
        401,
      );
      for (let i = 0; i < 5; i++)
        assert.equal((await request("/api/health/ready")).status, 200);
    });
    await check("ownership and admin rejection", async () => {
      assert.equal(
        (
          await request("/api/customers/other/cart/checkout", {
            method: "POST",
            token: f.token,
            body: {},
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await request("/api/admin/payments/synthetic/mark-paid", {
            method: "PATCH",
            token: f.token,
          })
        ).status,
        403,
      );
    });
    await check(
      "closed ordering, stale revisions and quantity guards",
      async () => {
        const rev = await fill(f);
        await q(
          'UPDATE "StoreSettings" SET "acceptingOrders"=false WHERE id=$1',
          ["main"],
        );
        assert.equal((await checkout(f, x(rev))).data.code, "ORDERING_CLOSED");
        await q(
          'UPDATE "StoreSettings" SET "acceptingOrders"=true WHERE id=$1',
          ["main"],
        );
        assert.equal((await checkout(f, x(rev - 1))).data.code, "CART_CHANGED");
        await q('UPDATE "CartItem" SET quantity=100 WHERE "cartId"=$1', [
          f.cart,
        ]);
        assert.equal((await checkout(f, x(rev))).data.code, "INVALID_QUANTITY");
      },
    );
    let cashOrder, cashRequest;
    await check("concurrent checkout and exact public response", async () => {
      const rev = await fill(f);
      cashRequest = x(rev);
      const result = await Promise.all([
        checkout(f, cashRequest),
        checkout(f, cashRequest),
      ]);
      assert.deepEqual(result.map((r) => r.status).sort(), [200, 201]);
      cashOrder = result.find((r) => r.status === 201).data;
      assert.equal(cashOrder.total, 0.3);
      assert.equal(cashOrder.status, "pending");
      const count = await q('SELECT id FROM "Order" WHERE "customerId"=$1', [
        f.customer,
      ]);
      assert.equal(count.rowCount, 1);
      const r = await request("/api/orders/" + cashOrder.id, {
        token: f.token,
      });
      assert.equal(r.status, 200);
      assert.equal(r.data.total, 0.3);
    });
    await check("concurrent cash settlement preserves timestamp", async () => {
      const p = await payment(cashOrder.id);
      const call = () =>
        request("/api/admin/payments/" + p.id + "/mark-paid", {
          method: "PATCH",
          token: f.admin,
        });
      const results = await Promise.all([call(), call()]);
      assert.equal(results[0].status, 200);
      assert.equal(results[1].status, 200);
      assert.equal(results[0].data.paidAt, results[1].data.paidAt);
      assert.equal(results[0].data.status, "paid");
    });
    await check(
      "closed-store replay and durable unused-key recovery",
      async () => {
        await q(
          'UPDATE "StoreSettings" SET "acceptingOrders"=false WHERE id=$1',
          ["main"],
        );
        assert.equal(
          (await checkout(f, cashRequest)).data.checkoutReplayed,
          true,
        );
        const unused = x(await fill(f));
        const path = "/api/customers/" + f.customer + "/cart/checkout/recover";
        assert.equal(
          (
            await request(path, {
              method: "POST",
              token: f.token,
              body: unused,
            })
          ).data.checkoutNotCreated,
          true,
        );
        assert.equal(
          (await checkout(f, unused)).data.code,
          "CHECKOUT_REQUEST_CLOSED",
        );
        await q(
          'UPDATE "StoreSettings" SET "acceptingOrders"=true WHERE id=$1',
          ["main"],
        );
      },
    );
    let pending;
    await check("synthetic provider creation only", async () => {
      const result = await checkout(f, x(await fill(f), "paymongo"));
      assert.equal(result.status, 201);
      assert(
        result.data.checkoutUrl.startsWith("https://checkout.example.test/"),
      );
      assert.equal(result.data.payment.amount, 0.3);
      pending = await payment(result.data.order.id);
      assert(pending.checkoutSessionId.startsWith("cs_lab_"));
    });
    await check("signature, mode, amount and currency rejection", async () => {
      assert.equal((await webhook(pending, { bad: true })).status, 401);
      assert.equal((await webhook(pending, { live: true })).status, 400);
      assert.equal((await webhook(pending, { amount: 31 })).status, 409);
      assert.equal((await webhook(pending, { currency: "USD" })).status, 409);
      assert.equal((await payment(pending.orderId)).status, "PENDING");
    });
    await check(
      "concurrent webhook settlement and duplicate timestamp",
      async () => {
        const data = signed(pending);
        const call = () =>
          request("/api/webhooks/paymongo", { method: "POST", ...data });
        const result = await Promise.all([call(), call()]);
        assert(result.every((r) => r.status === 200));
        const first = await payment(pending.orderId);
        assert.equal(first.status, "PAID");
        assert.equal((await call()).status, 200);
        assert.equal(
          (await payment(pending.orderId)).paidAt.toISOString(),
          first.paidAt.toISOString(),
        );
      },
    );
    await check(
      "cancelled order rolls back and records reconciliation",
      async () => {
        const r = await checkout(f, x(await fill(f), "paymongo"));
        const p = await payment(r.data.order.id);
        await q('UPDATE "Order" SET status=$1 WHERE id=$2', [
          "CANCELLED",
          p.orderId,
        ]);
        const failed = await webhook(p);
        assert.equal(failed.status, 409);
        assert.equal((await payment(p.orderId)).status, "PENDING");
        const issue = await q(
          'SELECT id FROM "PaymentReconciliationIssue" WHERE "orderId"=$1',
          [p.orderId],
        );
        assert.equal(issue.rowCount, 1);
      },
    );
    await check(
      "ambiguous provider failure retains committed order without retry",
      async () => {
        await q('UPDATE "Coffee" SET name=$1 WHERE id=$2', [
          "LAB_TIMEOUT",
          f.coffee,
        ]);
        const rev = await fill(f),
          intent = x(rev, "paymongo");
        const r = await checkout(f, intent);
        assert.equal(r.status, 502);
        assert(r.data.orderId);
        assert.equal((await checkout(f, intent)).data.checkoutReplayed, true);
        const p = await payment(r.data.orderId);
        assert.equal(p.checkoutSessionId, null);
        const attempt = await q(
          'SELECT "startedAt" FROM "PayMongoCheckoutAttempt" WHERE "paymentId"=$1',
          [p.id],
        );
        assert(attempt.rows[0].startedAt);
      },
    );
  } finally {
    try {
      await q(
        'DELETE FROM "PaymentReconciliationIssue" WHERE "providerEventId"=ANY($1::text[])',
        [events],
      );
      await q(
        'DELETE FROM "CheckoutRequest" WHERE "customerId"=ANY($1::text[])',
        [customers],
      );
      await q(
        'DELETE FROM "Payment" WHERE "orderId" IN (SELECT id FROM "Order" WHERE "customerId"=ANY($1::text[]))',
        [customers],
      );
      await q(
        'DELETE FROM "OrderItem" WHERE "orderId" IN (SELECT id FROM "Order" WHERE "customerId"=ANY($1::text[]))',
        [customers],
      );
      await q('DELETE FROM "Order" WHERE "customerId"=ANY($1::text[])', [
        customers,
      ]);
      await q('DELETE FROM "Customer" WHERE id=ANY($1::text[])', [customers]);
      await q('DELETE FROM "Coffee" WHERE id=ANY($1::text[])', [coffees]);
      if (savedStore)
        await q(
          'UPDATE "StoreSettings" SET "acceptingOrders"=$1,"updatedAt"=$2 WHERE id=$3',
          [savedStore.acceptingOrders, savedStore.updatedAt, "main"],
        );
    } finally {
      await client.end();
      await writeFile(
        ".hosted-results.json",
        JSON.stringify(
          {
            transport,
            providerMode: "synthetic",
            startedAt,
            finishedAt: new Date().toISOString(),
            checks,
            samples,
          },
          null,
          2,
        ) + "\n",
        { mode: 0o600 },
      );
    }
  }
  const times = samples.map((s) => s.ms).sort((a, b) => a - b);
  console.log(
    JSON.stringify({
      checks: checks.length,
      requests: samples.length,
      p50ClientMs: times[Math.floor(times.length * 0.5)],
      p95ClientMs: times[Math.floor(times.length * 0.95)],
      hostedCpu: "Requires provider analytics; not client latency",
      cleanup: "owned fixtures removed; settings restored",
    }),
  );
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  await runHosted(parseEnv(await readFile(".env.hosted", "utf8")));
}
