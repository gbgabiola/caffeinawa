import { Hono } from "hono";
import { eq } from "drizzle-orm";
import {
  Commerce,
  orderEntity,
  paymentEntity,
  Failure,
  type Provider,
  type CheckoutInput,
} from "./commerce";
import { usingDatabase, assertTestDatabase } from "./database";
import {
  authenticated,
  admin,
  owner,
  gate,
  paidWebhook,
  readBounded,
} from "./security";
import { forwardPhoto } from "./photo";
import { order } from "./schema";
export interface Bindings {
  LAB_ACCESS_TOKEN: string;
  DATABASE_URL: string;
  TEST_DATABASE_URL: string;
  JWT_SECRET: string;
  PAYMONGO_WEBHOOK_SECRET: string;
  NODE_PHOTO_ORIGIN?: string;
}
const unavailable: Provider = {
  create: async () => {
    throw new Failure(503, "PROVIDER_DISABLED_IN_LAB");
  },
  retrieve: async () => {
    throw new Failure(503, "PROVIDER_DISABLED_IN_LAB");
  },
};
export function createApp(
  provider: Provider = unavailable,
  syntheticPaymongo = false,
) {
  const app = new Hono<{ Bindings: Bindings }>();
  app.use("*", async (c, next) => {
    await gate(c.req.header("x-lab-access"), c.env.LAB_ACCESS_TOKEN);
    c.header("cache-control", "no-store");
    c.header("x-robots-tag", "noindex, nofollow");
    await next();
  });
  app.onError((e, c) => {
    if (e instanceof Failure)
      return c.json(
        { code: e.code, ...(e.orderId ? { orderId: e.orderId } : {}) },
        e.status,
      );
    return c.json({ code: "EXPERIMENT_UNAVAILABLE" }, 503);
  });
  app.get("/api/health/live", (c) => c.json({ status: "experimental" }));
  app.get("/api/health/ready", async (c) => {
    assertTestDatabase(c.env.DATABASE_URL, c.env.TEST_DATABASE_URL);
    await usingDatabase(c.env.DATABASE_URL, c.env.TEST_DATABASE_URL, (db) =>
      db.execute("select 1"),
    );
    return c.json({ status: "ok" });
  });
  app.get("/api/orders/:orderId", async (c) => {
    const u = await authenticated(
      c.req.header("authorization"),
      c.env.JWT_SECRET,
    );
    return usingDatabase(
      c.env.DATABASE_URL,
      c.env.TEST_DATABASE_URL,
      async (db) => {
        const [o] = await db
          .select({ customerId: order.customerId, status: order.status })
          .from(order)
          .where(eq(order.id, c.req.param("orderId")));
        if (!o) throw new Failure(404, "ORDER_MISSING");
        owner(u.sub, o.customerId);
        return c.json(
          await db.transaction((tx) => orderEntity(tx, c.req.param("orderId"))),
        );
      },
    );
  });
  app.on(
    "POST",
    [
      "/api/customers/:customerId/cart/checkout",
      "/api/customers/:customerId/cart/checkout/recover",
    ],
    async (c) => {
      const u = await authenticated(
        c.req.header("authorization"),
        c.env.JWT_SECRET,
      );
      owner(u.sub, c.req.param("customerId"));
      const raw = await readBounded(c.req.raw, 8192);
      let x: CheckoutInput;
      try {
        x = JSON.parse(new TextDecoder().decode(raw));
      } catch {
        throw new Failure(400, "INVALID_CHECKOUT");
      }
      return usingDatabase(
        c.env.DATABASE_URL,
        c.env.TEST_DATABASE_URL,
        async (db) => {
          const service = new Commerce(db, provider, syntheticPaymongo),
            op = c.req.path.endsWith("/recover") ? "recover" : "checkout";
          if (op === "checkout") {
            const result = await service.checkout(u.sub, x);
            return c.json(result, "checkoutReplayed" in result ? 200 : 201);
          }
          if (op === "recover") return c.json(await service.recover(u.sub, x));
          throw new Failure(404, "NOT_FOUND");
        },
      );
    },
  );
  app.patch("/api/admin/payments/:paymentId/mark-paid", async (c) => {
    const u = await authenticated(
      c.req.header("authorization"),
      c.env.JWT_SECRET,
    );
    admin(u.role);
    return usingDatabase(
      c.env.DATABASE_URL,
      c.env.TEST_DATABASE_URL,
      async (db) =>
        c.json(
          paymentEntity(
            await new Commerce(db, provider).cashPaid(c.req.param("paymentId")),
          ),
        ),
    );
  });
  app.post("/api/admin/coffee-images/:coffeeId", async (c) => {
    const u = await authenticated(
      c.req.header("authorization"),
      c.env.JWT_SECRET,
    );
    admin(u.role);
    return forwardPhoto(
      c.req.raw,
      c.req.param("coffeeId"),
      c.env.NODE_PHOTO_ORIGIN,
    );
  });
  app.post("/api/webhooks/paymongo", async (c) => {
    const raw = await readBounded(c.req.raw, 65536);
    const d = await paidWebhook(
      raw,
      c.req.header("paymongo-signature"),
      c.env.PAYMONGO_WEBHOOK_SECRET,
    );
    if (d)
      await usingDatabase(c.env.DATABASE_URL, c.env.TEST_DATABASE_URL, (db) =>
        new Commerce(db, provider).settle(d),
      );
    return c.json({ received: true });
  });
  return app;
}
export default createApp();
