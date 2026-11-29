import { jwtVerify } from "jose";
import { Failure } from "./commerce";
import type { PaidDetails } from "./commerce";
const bytes = (s: string) => new TextEncoder().encode(s);
export async function authenticated(
  header: string | undefined,
  secret: string,
) {
  try {
    if (!header?.startsWith("Bearer ") || !secret?.trim()) throw new Error();
    const { payload: p } = await jwtVerify(header.slice(7), bytes(secret), {
      algorithms: ["HS256"],
    });
    if (
      typeof p.sub !== "string" ||
      !p.sub.trim() ||
      typeof p.email !== "string" ||
      !p.email.trim() ||
      !["CUSTOMER", "ADMIN"].includes(String(p.role)) ||
      !Number.isSafeInteger(p.exp) ||
      Number(p.exp) <= 0
    )
      throw new Error();
    return { sub: p.sub, email: p.email, role: p.role as "CUSTOMER" | "ADMIN" };
  } catch {
    throw new Failure(401, "UNAUTHORIZED");
  }
}
export function owner(sub: string, customerId: string) {
  if (sub !== customerId) throw new Failure(403, "FORBIDDEN");
}
export function admin(role: string) {
  if (role !== "ADMIN") throw new Failure(403, "FORBIDDEN");
}
export async function gate(
  header: string | undefined,
  token: string | undefined,
) {
  if (!token || token.length < 32 || !header)
    throw new Failure(401, "LAB_ACCESS_REQUIRED");
  const key = await crypto.subtle.importKey(
    "raw",
    bytes(token),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
  const expected = await crypto.subtle.sign("HMAC", key, bytes("lab-access"));
  const other = await crypto.subtle.importKey(
    "raw",
    bytes(header),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const received = await crypto.subtle.sign("HMAC", other, bytes("lab-access"));
  if (
    !(await crypto.subtle.verify("HMAC", key, received, bytes("lab-access"))) ||
    new Uint8Array(expected).length !== 32
  )
    throw new Failure(401, "LAB_ACCESS_REQUIRED");
}
export async function readBounded(
  request: Request,
  max: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const length = request.headers.get("content-length");
  if (length && (!/^\d+$/.test(length) || Number(length) > max))
    throw new Failure(400, "BODY_TOO_LARGE");
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  let size = 0;
  const chunks: Uint8Array[] = [];
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > max) {
        await reader.cancel();
        throw new Failure(400, "BODY_TOO_LARGE");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const all = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    all.set(c, offset);
    offset += c.length;
  }
  return all;
}
function record(x: unknown): x is Record<string, unknown> {
  return !!x && typeof x === "object" && !Array.isArray(x);
}
function identifier(x: unknown): x is string {
  return typeof x === "string" && x.length > 0 && !/\s/.test(x);
}
export async function paidWebhook(
  raw: Uint8Array,
  header: string | undefined,
  secret: string,
): Promise<PaidDetails | null> {
  const unauthorized = () => {
    throw new Failure(401, "INVALID_SIGNATURE");
  };
  if (!secret?.trim() || !header) return unauthorized();
  const parts = header.split(",").map((s) => s.trim().split("="));
  if (
    parts.filter((p) => p[0] === "t").length !== 1 ||
    parts.filter((p) => p[0] === "te").length !== 1
  )
    return unauthorized();
  const stamp = parts.find((p) => p[0] === "t")?.[1],
    sig = parts.find((p) => p[0] === "te")?.[1];
  if (
    !stamp ||
    !/^\d+$/.test(stamp) ||
    !Number.isSafeInteger(Number(stamp)) ||
    Math.abs(Date.now() / 1000 - Number(stamp)) > 300 ||
    !sig ||
    !/^[a-f0-9]{64}$/i.test(sig)
  )
    return unauthorized();
  const key = await crypto.subtle.importKey(
    "raw",
    bytes(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const prefix = bytes(stamp + "."),
    message = new Uint8Array(prefix.length + raw.length);
  message.set(prefix);
  message.set(raw, prefix.length);
  if (
    !(await crypto.subtle.verify(
      "HMAC",
      key,
      Uint8Array.from(sig.match(/../g)!, (p) => parseInt(p, 16)),
      message,
    ))
  )
    return unauthorized();
  const bad = (): never => {
    throw new Failure(400, "INVALID_WEBHOOK");
  };
  let payload: unknown;
  try {
    payload = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw));
  } catch {
    return bad();
  }
  if (!record(payload) || !record(payload.data)) return bad();
  const e = payload.data;
  if (!identifier(e.id) || e.type !== "event" || !record(e.attributes))
    return bad();
  const a = e.attributes;
  if (a.livemode !== false || !identifier(a.type) || !record(a.data))
    return bad();
  if (a.type !== "checkout_session.payment.paid") return null;
  const session = a.data;
  if (
    !identifier(session.id) ||
    session.type !== "checkout_session" ||
    !record(session.attributes)
  )
    return bad();
  const d = session.attributes;
  if (
    !identifier(d.reference_number) ||
    !Array.isArray(d.payments) ||
    (d.livemode !== undefined && d.livemode !== false)
  )
    return bad();
  const paid: Record<string, unknown>[] = [];
  for (const p of d.payments) {
    if (
      !record(p) ||
      !identifier(p.id) ||
      (p.type !== undefined && p.type !== "payment") ||
      !record(p.attributes) ||
      !identifier(p.attributes.status)
    )
      return bad();
    if (p.attributes.status === "paid") paid.push(p.attributes);
  }
  if (paid.length !== 1) return bad();
  const p = paid[0];
  if (
    !Number.isSafeInteger(p.amount) ||
    Number(p.amount) <= 0 ||
    typeof p.currency !== "string" ||
    !/^[A-Z]{3}$/.test(p.currency) ||
    (p.livemode !== undefined && p.livemode !== false)
  )
    return bad();
  let intent: string | undefined;
  if (d.payment_intent !== undefined && d.payment_intent !== null) {
    if (!record(d.payment_intent) || !identifier(d.payment_intent.id))
      return bad();
    intent = d.payment_intent.id;
  }
  if (p.payment_intent_id !== undefined && p.payment_intent_id !== null) {
    if (
      !identifier(p.payment_intent_id) ||
      (intent && intent !== p.payment_intent_id)
    )
      return bad();
    intent = p.payment_intent_id;
  }
  return {
    providerEventId: e.id,
    checkoutSessionId: session.id,
    referenceNumber: d.reference_number,
    amountCents: Number(p.amount),
    currency: p.currency,
    paymentIntentId: intent,
  };
}
