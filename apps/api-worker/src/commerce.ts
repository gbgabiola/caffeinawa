import { and, eq, sql } from "drizzle-orm";
import Decimal from "decimal.js";
import { MAX_CART_ITEM_QUANTITY } from "@caffeinawa/types";
import type { Payment, Order } from "@caffeinawa/types";
import type { Database, Transaction } from "./database";
import * as s from "./schema";

export class Failure extends Error {
  constructor(
    public status: 400 | 401 | 403 | 404 | 409 | 502 | 503,
    public code: string,
    public orderId?: string,
  ) {
    super(code);
  }
}
const fail = (status: Failure["status"], code: string): never => {
  throw new Failure(status, code);
};
const id = () => crypto.randomUUID();
export interface CheckoutInput {
  paymentProvider: "cash" | "paymongo";
  idempotencyKey: string;
  cartRevision: number;
}
export interface Provider {
  create(body: string): Promise<{ id: string; url: string }>;
  retrieve(sessionId: string): Promise<{
    id: string;
    orderId: string;
    amount: string;
    currency: string;
    state: "unpaid" | "paid";
    active: boolean;
    url: string;
  }>;
}
export interface PaidDetails {
  providerEventId: string;
  checkoutSessionId: string;
  referenceNumber: string;
  amountCents: number;
  currency: string;
  paymentIntentId?: string;
}
export function quantity(n: number) {
  if (!Number.isSafeInteger(n) || n < 1 || n > MAX_CART_ITEM_QUANTITY)
    fail(400, "INVALID_QUANTITY");
}
function input(x: CheckoutInput) {
  if (
    !x ||
    !["cash", "paymongo"].includes(x.paymentProvider) ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      x.idempotencyKey,
    ) ||
    !Number.isInteger(x.cartRevision) ||
    x.cartRevision < 0 ||
    x.cartRevision > 2147483647
  )
    fail(400, "INVALID_CHECKOUT");
}
export async function orderEntity(
  tx: Transaction,
  orderId: string,
): Promise<Order> {
  const [o] = await tx.select().from(s.order).where(eq(s.order.id, orderId));
  if (!o) return fail(409, "ORDER_MISSING");
  const items = await tx
    .select()
    .from(s.orderItem)
    .where(eq(s.orderItem.orderId, orderId));
  return {
    id: o.id,
    customerId: o.customerId,
    status: o.status.toLowerCase() as Order["status"],
    total: new Decimal(o.total).toNumber(),
    createdAt: o.createdAt.toISOString(),
    items: items.map((i) => ({
      id: i.id,
      coffeeId: i.coffeeId,
      quantity: i.quantity,
      unitPrice: new Decimal(i.unitPrice).toNumber(),
    })),
  };
}
async function request(tx: Transaction, customerId: string, x: CheckoutInput) {
  const [customer] = await tx
    .select({ id: s.customer.id })
    .from(s.customer)
    .where(eq(s.customer.id, customerId));
  if (!customer) return fail(404, "CUSTOMER_MISSING");
  await tx
    .insert(s.checkoutRequest)
    .values({
      customerId,
      idempotencyKey: x.idempotencyKey,
      cartRevision: x.cartRevision,
      paymentProvider: x.paymentProvider === "cash" ? "CASH" : "PAYMONGO",
    })
    .onConflictDoNothing();
  const [r] = await tx
    .select()
    .from(s.checkoutRequest)
    .where(
      and(
        eq(s.checkoutRequest.customerId, customerId),
        eq(s.checkoutRequest.idempotencyKey, x.idempotencyKey),
      ),
    )
    .for("update");
  if (
    r.paymentProvider.toLowerCase() !== x.paymentProvider ||
    r.cartRevision !== x.cartRevision
  )
    return fail(409, "CHECKOUT_KEY_REUSED");
  return r;
}
export function paymentEntity(p: typeof s.payment.$inferSelect): Payment {
  return {
    id: p.id,
    orderId: p.orderId,
    provider: p.provider.toLowerCase() as Payment["provider"],
    checkoutSessionId: p.checkoutSessionId ?? undefined,
    paymentIntentId: p.paymentIntentId ?? undefined,
    providerEventId: p.providerEventId ?? undefined,
    amount: new Decimal(p.amount).toNumber(),
    currency: p.currency,
    status: p.status.toLowerCase() as Payment["status"],
    paidAt: p.paidAt?.toISOString(),
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}
export class Commerce {
  constructor(
    private db: Database,
    private provider: Provider,
    private enabled = false,
  ) {}
  async add(customerId: string, coffeeId: string, amount: number) {
    quantity(amount);
    return this.db.transaction(async (tx) => {
      await tx
        .insert(s.cart)
        .values({ id: id(), customerId, updatedAt: new Date() })
        .onConflictDoNothing();
      const [cart] = await tx
        .select()
        .from(s.cart)
        .where(eq(s.cart.customerId, customerId))
        .for("update");
      const [coffee] = await tx
        .select()
        .from(s.coffee)
        .where(eq(s.coffee.id, coffeeId));
      if (!coffee) return fail(404, "COFFEE_MISSING");
      if (!coffee.available) return fail(400, "COFFEE_UNAVAILABLE");
      const [item] = await tx
        .select()
        .from(s.cartItem)
        .where(
          and(
            eq(s.cartItem.cartId, cart.id),
            eq(s.cartItem.coffeeId, coffeeId),
          ),
        );
      const next = (item?.quantity ?? 0) + amount;
      quantity(next);
      if (item) quantity(item.quantity);
      await tx
        .insert(s.cartItem)
        .values({ id: id(), cartId: cart.id, coffeeId, quantity: next })
        .onConflictDoUpdate({
          target: [s.cartItem.cartId, s.cartItem.coffeeId],
          set: { quantity: next },
        });
      await tx
        .update(s.cart)
        .set({ revision: cart.revision + 1, updatedAt: new Date() })
        .where(eq(s.cart.id, cart.id));
      return { revision: cart.revision + 1, quantity: next };
    });
  }
  async recover(customerId: string, x: CheckoutInput) {
    input(x);
    return this.db.transaction(async (tx) => {
      const r = await request(tx, customerId, x);
      if (r.status === "COMPLETED" && r.orderId)
        return {
          checkoutReplayed: true,
          paymentProvider: x.paymentProvider,
          order: await orderEntity(tx, r.orderId),
        };
      await tx
        .update(s.checkoutRequest)
        .set({ status: "CANCELLED" })
        .where(
          and(
            eq(s.checkoutRequest.customerId, customerId),
            eq(s.checkoutRequest.idempotencyKey, x.idempotencyKey),
          ),
        );
      return { checkoutNotCreated: true };
    });
  }
  async checkout(customerId: string, x: CheckoutInput) {
    input(x);
    // Existing completed keys replay even when new PayMongo creation is disabled.
    const [previous] = await this.db
      .select()
      .from(s.checkoutRequest)
      .where(
        and(
          eq(s.checkoutRequest.customerId, customerId),
          eq(s.checkoutRequest.idempotencyKey, x.idempotencyKey),
        ),
      );
    if (
      x.paymentProvider === "paymongo" &&
      !this.enabled &&
      previous?.status !== "COMPLETED"
    )
      return fail(400, "PAYMONGO_DISABLED");
    const result = await this.db.transaction(async (tx) => {
      const r = await request(tx, customerId, x);
      if (r.status === "COMPLETED" && r.orderId)
        return {
          checkoutReplayed: true as const,
          paymentProvider: x.paymentProvider,
          order: await orderEntity(tx, r.orderId),
        };
      if (r.status === "CANCELLED") return fail(409, "CHECKOUT_REQUEST_CLOSED");
      const [cart] = await tx
        .select()
        .from(s.cart)
        .where(eq(s.cart.customerId, customerId))
        .for("update");
      const [store] = await tx
        .select()
        .from(s.storeSettings)
        .where(eq(s.storeSettings.id, "main"))
        .for("share");
      if (!store?.acceptingOrders) return fail(409, "ORDERING_CLOSED");
      if (!cart) return fail(400, "CART_EMPTY");
      if (cart.revision !== x.cartRevision) return fail(409, "CART_CHANGED");
      const items = await tx
        .select({ item: s.cartItem, coffee: s.coffee })
        .from(s.cartItem)
        .innerJoin(s.coffee, eq(s.cartItem.coffeeId, s.coffee.id))
        .where(eq(s.cartItem.cartId, cart.id));
      if (!items.length) return fail(400, "CART_EMPTY");
      let total = new Decimal(0);
      for (const { item, coffee } of items) {
        quantity(item.quantity);
        if (!coffee.available) return fail(400, "COFFEE_UNAVAILABLE");
        total = total.add(new Decimal(coffee.price).mul(item.quantity));
      }
      const orderId = id(),
        paymentId = id();
      await tx
        .insert(s.order)
        .values({ id: orderId, customerId, total: total.toFixed() });
      await tx.insert(s.orderItem).values(
        items.map(({ item, coffee }) => ({
          id: id(),
          orderId,
          coffeeId: coffee.id,
          quantity: item.quantity,
          unitPrice: coffee.price,
        })),
      );
      await tx.insert(s.payment).values({
        id: paymentId,
        orderId,
        provider: x.paymentProvider === "cash" ? "CASH" : "PAYMONGO",
        amount: total.toFixed(),
        updatedAt: new Date(),
      });
      if (x.paymentProvider === "paymongo") {
        const body = JSON.stringify({
          orderId,
          amount: total.toFixed(),
          currency: "PHP",
          items: items.map(({ item, coffee }) => ({
            name: coffee.name,
            unitPrice: coffee.price,
            quantity: item.quantity,
          })),
        });
        const hash = await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(body),
        );
        await tx.insert(s.payMongoCheckoutAttempt).values({
          paymentId,
          requestBody: body,
          scopeHash: Array.from(new Uint8Array(hash), (b) =>
            b.toString(16).padStart(2, "0"),
          ).join(""),
        });
      }
      await tx.delete(s.cartItem).where(eq(s.cartItem.cartId, cart.id));
      await tx
        .update(s.cart)
        .set({ revision: cart.revision + 1, updatedAt: new Date() })
        .where(eq(s.cart.id, cart.id));
      await tx
        .update(s.checkoutRequest)
        .set({ status: "COMPLETED", orderId })
        .where(
          and(
            eq(s.checkoutRequest.customerId, customerId),
            eq(s.checkoutRequest.idempotencyKey, x.idempotencyKey),
          ),
        );
      return { created: await orderEntity(tx, orderId), paymentId };
    });
    if ("checkoutReplayed" in result) return result;
    if (x.paymentProvider === "cash") return result.created;
    try {
      const session = await this.createOnce(result.paymentId);
      return {
        order: result.created,
        payment: session.payment,
        checkoutUrl: session.url,
      };
    } catch {
      throw new Failure(502, "PAYMENT_CHECKOUT_UNAVAILABLE", result.created.id);
    }
  }
  private async createOnce(paymentId: string) {
    const [attempt] = await this.db
      .update(s.payMongoCheckoutAttempt)
      .set({ startedAt: new Date() })
      .where(
        and(
          eq(s.payMongoCheckoutAttempt.paymentId, paymentId),
          sql`${s.payMongoCheckoutAttempt.startedAt} IS NULL`,
        ),
      )
      .returning();
    if (!attempt) return fail(409, "PAYMENT_REVIEW_REQUIRED");
    // Immutable claim is never released after provider failures. No transaction spans fetch.
    const session = await this.provider.create(attempt.requestBody);
    const [attached] = await this.db
      .update(s.payment)
      .set({ checkoutSessionId: session.id, updatedAt: new Date() })
      .where(
        and(
          eq(s.payment.id, paymentId),
          sql`${s.payment.checkoutSessionId} IS NULL`,
        ),
      )
      .returning();
    if (!attached) return fail(409, "PAYMENT_REVIEW_REQUIRED");
    return { ...session, payment: paymentEntity(attached) };
  }
  async resume(customerId: string, orderId: string) {
    if (!this.enabled) return fail(503, "PAYMONGO_DISABLED");
    const [order] = await this.db
      .select()
      .from(s.order)
      .where(and(eq(s.order.id, orderId), eq(s.order.customerId, customerId)));
    if (!order) return fail(404, "ORDER_MISSING");
    const payments = await this.db
      .select()
      .from(s.payment)
      .where(eq(s.payment.orderId, orderId));
    const payment = payments[0];
    if (
      payments.length !== 1 ||
      payment.provider !== "PAYMONGO" ||
      payment.status !== "PENDING" ||
      order.status !== "PENDING" ||
      !new Decimal(payment.amount).eq(order.total) ||
      payment.currency !== "PHP"
    )
      return fail(409, "PAYMENT_REVIEW_REQUIRED");
    let sessionId = payment.checkoutSessionId;
    if (!sessionId) sessionId = (await this.createOnce(payment.id)).id;
    const session = await this.provider.retrieve(sessionId);
    if (
      session.id !== sessionId ||
      session.orderId !== orderId ||
      !new Decimal(session.amount).eq(payment.amount) ||
      session.currency !== "PHP"
    )
      return fail(409, "PAYMENT_REVIEW_REQUIRED");
    const [current] = await this.db
      .select()
      .from(s.payment)
      .where(eq(s.payment.id, payment.id));
    const [currentOrder] = await this.db
      .select()
      .from(s.order)
      .where(eq(s.order.id, orderId));
    if (current.status === "PAID" || session.state === "paid")
      return { status: "awaiting_confirmation" };
    if (current.status !== "PENDING" || currentOrder.status !== "PENDING")
      return fail(409, "PAYMENT_REVIEW_REQUIRED");
    return session.active
      ? { status: "ready", checkoutUrl: session.url }
      : { status: "unavailable" };
  }
  async cashPaid(paymentId: string) {
    return this.db.transaction(async (tx) => {
      const [p] = await tx
        .select()
        .from(s.payment)
        .where(eq(s.payment.id, paymentId))
        .for("update");
      if (!p) return fail(404, "PAYMENT_MISSING");
      if (p.provider !== "CASH") return fail(400, "INVALID_PROVIDER");
      if (p.status === "PAID") return p;
      if (p.status !== "PENDING") return fail(400, "INVALID_PAYMENT_STATUS");
      const [o] = await tx
        .select()
        .from(s.order)
        .where(eq(s.order.id, p.orderId))
        .for("update");
      if (!o || o.status === "CANCELLED")
        return fail(400, "INVALID_ORDER_STATUS");
      const [paid] = await tx
        .update(s.payment)
        .set({ status: "PAID", paidAt: new Date(), updatedAt: new Date() })
        .where(eq(s.payment.id, p.id))
        .returning();
      await tx
        .update(s.order)
        .set({ status: "CONFIRMED" })
        .where(and(eq(s.order.id, o.id), eq(s.order.status, "PENDING")));
      return paid;
    });
  }
  async settle(d: PaidDetails) {
    try {
      return await this.db.transaction(async (tx) => {
        const [p] = await tx
          .select()
          .from(s.payment)
          .where(eq(s.payment.checkoutSessionId, d.checkoutSessionId))
          .for("update");
        if (!p) return fail(409, "PAYMENT_NOT_FOUND");
        if (p.provider !== "PAYMONGO") return fail(409, "INVALID_PROVIDER");
        if (p.orderId !== d.referenceNumber)
          return fail(409, "ORDER_REFERENCE_MISMATCH");
        if (
          !new Decimal(p.amount).mul(100).eq(d.amountCents) ||
          p.currency !== d.currency ||
          (p.paymentIntentId && p.paymentIntentId !== d.paymentIntentId)
        )
          return fail(409, "PAYMENT_DETAILS_MISMATCH");
        if (p.status === "PAID") return p;
        if (p.status !== "PENDING") return fail(409, "INVALID_PAYMENT_STATUS");
        const [o] = await tx
          .select()
          .from(s.order)
          .where(eq(s.order.id, p.orderId))
          .for("update");
        if (!o) return fail(409, "ORDER_NOT_FOUND");
        if (o.status !== "PENDING") return fail(409, "INVALID_ORDER_STATUS");
        const [paid] = await tx
          .update(s.payment)
          .set({
            status: "PAID",
            paidAt: new Date(),
            providerEventId: d.providerEventId,
            paymentIntentId: d.paymentIntentId,
            updatedAt: new Date(),
          })
          .where(eq(s.payment.id, p.id))
          .returning();
        await tx
          .update(s.order)
          .set({ status: "CONFIRMED" })
          .where(eq(s.order.id, o.id));
        return paid;
      });
    } catch (e) {
      if (e instanceof Failure && e.status === 409) {
        // Reconciliation survives the rolled-back settlement. Preserve original failure.
        try {
          await this.db
            .insert(s.paymentReconciliationIssue)
            .values({
              id: id(),
              providerEventId: d.providerEventId,
              checkoutSessionId: d.checkoutSessionId,
              orderId: d.referenceNumber,
              reason:
                e.code as typeof s.paymentReconciliationIssue.$inferInsert.reason,
            })
            .onConflictDoNothing();
        } catch {
          /* Original error remains authoritative. */
        }
      }
      throw e;
    }
  }
}
