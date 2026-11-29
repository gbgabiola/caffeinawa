// Read-only mapping of Prisma-owned tables. Never use drizzle-kit push/migrate here.
import { sql } from "drizzle-orm";
import {
  pgTable,
  pgEnum,
  text,
  uuid,
  integer,
  boolean,
  numeric,
  timestamp,
  primaryKey,
  uniqueIndex,
  index,
  check,
} from "drizzle-orm/pg-core";
export const CoffeeCategory = pgEnum("CoffeeCategory", [
  "espresso",
  "latte",
  "cappuccino",
  "americano",
  "cold_brew",
  "non_coffee",
]);
export const OrderStatus = pgEnum("OrderStatus", [
  "PENDING",
  "CONFIRMED",
  "PREPARING",
  "READY",
  "COMPLETED",
  "CANCELLED",
]);
export const CustomerRole = pgEnum("CustomerRole", ["CUSTOMER", "ADMIN"]);
export const PaymentProvider = pgEnum("PaymentProvider", ["PAYMONGO", "CASH"]);
export const PaymentStatus = pgEnum("PaymentStatus", [
  "PENDING",
  "PAID",
  "FAILED",
  "EXPIRED",
  "CANCELLED",
]);
export const PaymentIssueReason = pgEnum("PaymentIssueReason", [
  "PAYMENT_NOT_FOUND",
  "INVALID_PROVIDER",
  "ORDER_REFERENCE_MISMATCH",
  "INVALID_PAYMENT_STATUS",
  "INVALID_ORDER_STATUS",
  "ORDER_NOT_FOUND",
  "PAYMENT_DETAILS_MISMATCH",
]);
export const PaymentIssueStatus = pgEnum("PaymentIssueStatus", [
  "OPEN",
  "REVIEWED",
]);
export const CheckoutRequestStatus = pgEnum("CheckoutRequestStatus", [
  "PENDING",
  "COMPLETED",
  "CANCELLED",
]);
export const coffee = pgTable(
  "Coffee",
  {
    id: text("id").primaryKey().notNull(),
    name: text("name").notNull(),
    description: text("description").notNull(),
    category: CoffeeCategory("category").notNull(),
    price: numeric("price", { precision: 65, scale: 30 }).notNull(),
    available: boolean("available").notNull().default(true),
    imageUrl: text("imageUrl"),
    imagePublicId: text("imagePublicId"),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updatedAt", { precision: 3, mode: "date" }).notNull(),
  },
  (t) => [
    index("Coffee_category_available_idx").on(t.category, t.available),
    index("Coffee_createdAt_idx").on(t.createdAt),
  ],
);
export const customer = pgTable(
  "Customer",
  {
    id: text("id").primaryKey().notNull(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    passwordHash: text("passwordHash"),
    role: CustomerRole("role").notNull().default("CUSTOMER"),
  },
  (t) => [
    uniqueIndex("Customer_email_key").on(t.email),
    index("Customer_name_idx").on(t.name),
  ],
);
export const order = pgTable(
  "Order",
  {
    id: text("id").primaryKey().notNull(),
    customerId: text("customerId")
      .notNull()
      .references(() => customer.id, {
        onDelete: "restrict",
        onUpdate: "cascade",
      }),
    status: OrderStatus("status").notNull().default("PENDING"),
    total: numeric("total", { precision: 65, scale: 30 }).notNull(),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("Order_customerId_createdAt_idx").on(t.customerId, t.createdAt),
    index("Order_status_createdAt_idx").on(t.status, t.createdAt),
    index("Order_createdAt_idx").on(t.createdAt),
  ],
);
export const orderItem = pgTable(
  "OrderItem",
  {
    id: text("id").primaryKey().notNull(),
    quantity: integer("quantity").notNull(),
    unitPrice: numeric("unitPrice", { precision: 65, scale: 30 }).notNull(),
    orderId: text("orderId")
      .notNull()
      .references(() => order.id, { onDelete: "cascade", onUpdate: "cascade" }),
    coffeeId: text("coffeeId")
      .notNull()
      .references(() => coffee.id, {
        onDelete: "restrict",
        onUpdate: "cascade",
      }),
  },
  (t) => [
    index("OrderItem_orderId_idx").on(t.orderId),
    index("OrderItem_coffeeId_idx").on(t.coffeeId),
  ],
);
export const cart = pgTable(
  "Cart",
  {
    revision: integer("revision").notNull().default(0),
    id: text("id").primaryKey().notNull(),
    customerId: text("customerId")
      .notNull()
      .references(() => customer.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updatedAt", { precision: 3, mode: "date" }).notNull(),
  },
  (t) => [uniqueIndex("Cart_customerId_key").on(t.customerId)],
);
export const cartItem = pgTable(
  "CartItem",
  {
    id: text("id").primaryKey().notNull(),
    cartId: text("cartId")
      .notNull()
      .references(() => cart.id, { onDelete: "cascade", onUpdate: "cascade" }),
    coffeeId: text("coffeeId")
      .notNull()
      .references(() => coffee.id, {
        onDelete: "restrict",
        onUpdate: "cascade",
      }),
    quantity: integer("quantity").notNull(),
  },
  (t) => [uniqueIndex("CartItem_cartId_coffeeId_key").on(t.cartId, t.coffeeId)],
);
export const payment = pgTable(
  "Payment",
  {
    id: text("id").primaryKey().notNull(),
    orderId: text("orderId")
      .notNull()
      .references(() => order.id, {
        onDelete: "restrict",
        onUpdate: "cascade",
      }),
    provider: PaymentProvider("provider").notNull().default("CASH"),
    checkoutSessionId: text("checkoutSessionId"),
    paymentIntentId: text("paymentIntentId"),
    providerEventId: text("providerEventId"),
    amount: numeric("amount", { precision: 65, scale: 30 }).notNull(),
    currency: text("currency").notNull().default("PHP"),
    status: PaymentStatus("status").notNull().default("PENDING"),
    paidAt: timestamp("paidAt", { precision: 3, mode: "date" }),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updatedAt", { precision: 3, mode: "date" }).notNull(),
  },
  (t) => [
    uniqueIndex("Payment_checkoutSessionId_key").on(t.checkoutSessionId),
    uniqueIndex("Payment_providerEventId_key").on(t.providerEventId),
    index("Payment_orderId_createdAt_idx").on(t.orderId, t.createdAt),
    index("Payment_status_createdAt_idx").on(t.status, t.createdAt),
    index("Payment_provider_status_createdAt_idx").on(
      t.provider,
      t.status,
      t.createdAt,
    ),
    index("Payment_createdAt_idx").on(t.createdAt),
  ],
);
export const paymentReconciliationIssue = pgTable(
  "PaymentReconciliationIssue",
  {
    id: text("id").primaryKey().notNull(),
    providerEventId: text("providerEventId").notNull(),
    checkoutSessionId: text("checkoutSessionId").notNull(),
    paymentId: text("paymentId"),
    orderId: text("orderId"),
    reason: PaymentIssueReason("reason").notNull(),
    status: PaymentIssueStatus("status").notNull().default("OPEN"),
    recordedAt: timestamp("recordedAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow(),
    reviewedAt: timestamp("reviewedAt", { precision: 3, mode: "date" }),
  },
  (t) => [
    uniqueIndex("PaymentReconciliationIssue_providerEventId_key").on(
      t.providerEventId,
    ),
    index("PaymentReconciliationIssue_status_recordedAt_idx").on(
      t.status,
      t.recordedAt,
    ),
    index("PaymentReconciliationIssue_checkoutSessionId_idx").on(
      t.checkoutSessionId,
    ),
    index("PaymentReconciliationIssue_orderId_idx").on(t.orderId),
  ],
);
export const storeSettings = pgTable(
  "StoreSettings",
  {
    id: text("id").primaryKey().notNull().default("main"),
    acceptingOrders: boolean("acceptingOrders").notNull().default(false),
    updatedAt: timestamp("updatedAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [check("StoreSettings_singleton_check", sql`${t.id} = 'main'`)],
);
export const checkoutRequest = pgTable(
  "CheckoutRequest",
  {
    customerId: text("customerId")
      .notNull()
      .references(() => customer.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    idempotencyKey: uuid("idempotencyKey").notNull(),
    paymentProvider: PaymentProvider("paymentProvider").notNull(),
    cartRevision: integer("cartRevision").notNull(),
    status: CheckoutRequestStatus("status").notNull().default("PENDING"),
    orderId: text("orderId").references(() => order.id, {
      onDelete: "cascade",
      onUpdate: "cascade",
    }),
    createdAt: timestamp("createdAt", { precision: 3, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("CheckoutRequest_orderId_key").on(t.orderId),
    primaryKey({
      columns: [t.customerId, t.idempotencyKey],
      name: "CheckoutRequest_pkey",
    }),
    check("CheckoutRequest_revision_check", sql`${t.cartRevision} >= 0`),
    check(
      "CheckoutRequest_outcome_check",
      sql`(${t.status} = 'COMPLETED' AND ${t.orderId} IS NOT NULL) OR (${t.status} <> 'COMPLETED' AND ${t.orderId} IS NULL)`,
    ),
  ],
);
export const payMongoCheckoutAttempt = pgTable("PayMongoCheckoutAttempt", {
  startedAt: timestamp("startedAt", { precision: 3, mode: "date" }),
  paymentId: text("paymentId")
    .primaryKey()
    .notNull()
    .references(() => payment.id, { onDelete: "cascade", onUpdate: "cascade" }),
  requestBody: text("requestBody").notNull(),
  scopeHash: text("scopeHash").notNull(),
  createdAt: timestamp("createdAt", { precision: 3, mode: "date" })
    .notNull()
    .defaultNow(),
});
