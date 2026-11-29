import { expect, test } from "vitest";
import { SignJWT } from "jose";
import { createHmac } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { authenticated, gate, paidWebhook, readBounded } from "../src/security";
import { createApp } from "../src/index";
import { forwardPhoto } from "../src/photo";
const secret =
  "synthetic-only-signing-secret-123456789012345678901234567890123456789";
const env = {
  LAB_ACCESS_TOKEN: secret,
  JWT_SECRET: secret,
  DATABASE_URL: "",
  TEST_DATABASE_URL: "",
  PAYMONGO_WEBHOOK_SECRET: secret,
};
async function token(role = "CUSTOMER", expiry = true, algorithm = "HS256") {
  let j = new SignJWT({
    sub: "owner",
    email: "fixture@example.test",
    role,
  }).setProtectedHeader({ alg: algorithm });
  if (expiry) j = j.setExpirationTime("15m");
  return j.sign(new TextEncoder().encode(secret));
}
const app = createApp();
test("lab access fails closed before any database access", async () => {
  expect((await app.request("/api/health/live", {}, env)).status).toBe(401);
  expect(
    (
      await app.request(
        "/api/health/live",
        { headers: { "x-lab-access": secret } },
        env,
      )
    ).status,
  ).toBe(200);
  await expect(gate("wrong", secret)).rejects.toMatchObject({ status: 401 });
});
test("requires HS256, valid claims and expiry", async () => {
  expect((await authenticated("Bearer " + (await token()), secret)).sub).toBe(
    "owner",
  );
  for (const t of [
    await token("ADMIN", false),
    await token("ROOT"),
    await token("ADMIN", true, "HS384"),
    "bad",
  ])
    await expect(authenticated("Bearer " + t, secret)).rejects.toMatchObject({
      status: 401,
    });
  const expired = await new SignJWT({
    sub: "owner",
    email: "x",
    role: "CUSTOMER",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime(1)
    .sign(new TextEncoder().encode(secret));
  await expect(
    authenticated("Bearer " + expired, secret),
  ).rejects.toMatchObject({ status: 401 });
});
test("ownership and admin rejections precede DB and photo forwarding", async () => {
  const headers = {
    "x-lab-access": secret,
    authorization: "Bearer " + (await token()),
  };
  expect(
    (
      await app.request(
        "/api/customers/other/cart/checkout",
        { method: "POST", headers, body: "{}" },
        env,
      )
    ).status,
  ).toBe(403);
  expect(
    (
      await app.request(
        "/api/admin/payments/synthetic/mark-paid",
        { method: "PATCH", headers },
        env,
      )
    ).status,
  ).toBe(403);
  expect(
    (
      await app.request(
        "/api/admin/coffee-images/synthetic",
        { method: "POST", headers },
        env,
      )
    ).status,
  ).toBe(403);
});
function event() {
  return {
    data: {
      id: "evt_synthetic",
      type: "event",
      attributes: {
        type: "checkout_session.payment.paid",
        livemode: false,
        data: {
          id: "cs_synthetic",
          type: "checkout_session",
          attributes: {
            reference_number: "order_synthetic",
            payments: [
              {
                id: "pay_synthetic",
                attributes: { status: "paid", amount: 30, currency: "PHP" },
              },
            ],
          },
        },
      },
    },
  };
}
function signed(e: unknown, offset = 0) {
  const body = new TextEncoder().encode(JSON.stringify(e));
  const t = String(Math.floor(Date.now() / 1000) + offset);
  return {
    body,
    signature: `t=${t},te=${createHmac("sha256", secret)
      .update(t + ".")
      .update(body)
      .digest("hex")}`,
  };
}
test("signed raw webhook is accepted; tampered/stale/duplicate signatures rejected", async () => {
  const { body, signature } = signed(event());
  expect(await paidWebhook(body, signature, secret)).toMatchObject({
    amountCents: 30,
    currency: "PHP",
  });
  await expect(
    paidWebhook(new Uint8Array([...body, 32]), signature, secret),
  ).rejects.toMatchObject({ status: 401 });
  const old = signed(event(), -301);
  await expect(
    paidWebhook(old.body, old.signature, secret),
  ).rejects.toMatchObject({ status: 401 });
  await expect(
    paidWebhook(body, signature + ",te=00", secret),
  ).rejects.toMatchObject({ status: 401 });
});
test("wrong mode and missing paid details cannot become settlement evidence", async () => {
  const live = event();
  live.data.attributes.livemode = true;
  const a = signed(live);
  await expect(paidWebhook(a.body, a.signature, secret)).rejects.toMatchObject({
    status: 400,
  });
  const wrong = event();
  wrong.data.attributes.data.attributes.payments[0].attributes.amount = 0;
  const b = signed(wrong);
  await expect(paidWebhook(b.body, b.signature, secret)).rejects.toMatchObject({
    status: 400,
  });
});
test("body bound checks stream bytes rather than trusting content-length", async () => {
  const r = new Request("http://fixture", {
    method: "POST",
    body: new Uint8Array(12),
    headers: { "content-length": "1" },
  });
  await expect(readBounded(r, 10)).rejects.toMatchObject({
    code: "BODY_TOO_LARGE",
  });
});
test("bounded forwarding uses the real loopback receiver once and preserves rejection/status", async () => {
  let calls = 0;
  let received: Buffer | undefined;
  const server = createServer(async (req, res) => {
    calls++;
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    received = Buffer.concat(chunks);
    res.writeHead(400, { "content-type": "application/json" });
    res.end(JSON.stringify({ message: "Invalid photo; current photo kept" }));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const addr = server.address();
  if (!addr || typeof addr === "string") throw new Error();
  try {
    const image = new Uint8Array([255, 216, 1, 2, 3]);
    const request = new Request("http://lab", {
      method: "POST",
      body: image,
      headers: {
        authorization: "Bearer synthetic",
        "content-type": "image/jpeg",
      },
    });
    const result = await forwardPhoto(
      request,
      crypto.randomUUID(),
      `http://127.0.0.1:${addr.port}`,
    );
    expect(result.status).toBe(400);
    expect(await result.json()).toMatchObject({
      message: "Invalid photo; current photo kept",
    });
    expect(received).toEqual(Buffer.from(image));
    expect(calls).toBe(1);
    await expect(
      forwardPhoto(
        new Request("http://lab", {
          method: "POST",
          body: new Uint8Array(3 * 1024 * 1024 + 1),
        }),
        crypto.randomUUID(),
        `http://127.0.0.1:${addr.port}`,
      ),
    ).rejects.toMatchObject({ code: "BODY_TOO_LARGE" });
    expect(calls).toBe(1);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
test("uncertain photo upload is attempted once and never mutates local data", async () => {
  let calls = 0;
  await expect(
    forwardPhoto(
      new Request("http://lab", { method: "POST", body: "synthetic" }),
      crypto.randomUUID(),
      "http://127.0.0.1:1234",
      async () => {
        calls++;
        throw new Error("timeout");
      },
    ),
  ).rejects.toMatchObject({ code: "PHOTO_UPLOAD_UNCERTAIN" });
  expect(calls).toBe(1);
  await expect(
    forwardPhoto(
      new Request("http://lab"),
      crypto.randomUUID(),
      "https://caffeinawa-api.onrender.com",
    ),
  ).rejects.toMatchObject({ code: "NODE_PHOTO_UNAVAILABLE" });
});

test("photo redirects never forward credentials to another origin", async () => {
  let calls = 0;
  await expect(
    forwardPhoto(
      new Request("http://lab", { method: "POST", body: "fixture" }),
      crypto.randomUUID(),
      "http://127.0.0.1:1234",
      async (_url, init) => {
        calls++;
        expect(init?.redirect).toBe("manual");
        return new Response(null, {
          status: 302,
          headers: { location: "https://untrusted.example.test" },
        });
      },
    ),
  ).rejects.toMatchObject({ code: "PHOTO_UPLOAD_UNCERTAIN" });
  expect(calls).toBe(1);
});
