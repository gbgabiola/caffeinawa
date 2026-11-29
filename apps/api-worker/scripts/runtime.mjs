import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { hash, verify } from "argon2";
import { unstable_dev } from "wrangler";
const token = randomBytes(32).toString("hex");
const password = "synthetic-feasibility-password";
const encoded = await hash(password);
assert(["m=65536,p=4,t=3", "m=65536,t=3,p=4"].includes(encoded.split("$")[3]));
assert(await verify(encoded, password));
const worker = await unstable_dev("src/runtime-probe.ts", {
  config: "wrangler.jsonc",
  local: true,
  logLevel: "error",
  port: 0,
  vars: { LAB_ACCESS_TOKEN: token },
  experimental: { disableExperimentalWarning: true },
});
try {
  assert.equal((await worker.fetch()).status, 401);
  const r = await worker.fetch("/", {
    method: "POST",
    headers: { "x-lab-access": token, "content-type": "application/json" },
    body: JSON.stringify({ hash: encoded, password }),
  });
  assert.equal(r.status, 200);
  const result = await r.json();
  if (result.supported) assert.equal(result.verified, true);
  console.log(
    JSON.stringify({
      runtime: "local workerd",
      parameters: "Argon2id m=65536,t=3,p=4",
      ...result,
      hostedCpu: "NOT MEASURED",
      decision:
        "Retain Node authentication until hosted Free compatibility is proven",
    }),
  );
} finally {
  await worker.stop();
}

// Exercise the actual Hono bundle in workerd and retain the real Node/Sharp decoder.
const { createServer } = await import("node:http");
const { once } = await import("node:events");
const { createRequire } = await import("node:module");
const { SignJWT } = await import("jose");
const apiRequire = createRequire(
  new URL("../../api/package.json", import.meta.url),
);
const sharp = apiRequire("sharp");
const { CoffeeImageService } = await import(
  new URL("../../api/dist/coffee/coffee-image.service.js", import.meta.url)
);
const coffeeId = crypto.randomUUID();
let currentPhoto = "https://example.test/old.webp";
let calls = 0;
const service = new CoffeeImageService({
  coffee: {
    findUnique: async () => ({
      id: coffeeId,
      imageUrl: currentPhoto,
      imagePublicId: "old",
    }),
    updateMany: async ({ data }) => {
      currentPhoto = data.imageUrl;
      return { count: 1 };
    },
  },
});
const saved = Object.fromEntries(
  [
    "COFFEE_IMAGE_UPLOAD_ENABLED",
    "CLOUDINARY_CLOUD_NAME",
    "CLOUDINARY_API_KEY",
    "CLOUDINARY_API_SECRET",
  ].map((k) => [k, process.env[k]]),
);
Object.assign(process.env, {
  COFFEE_IMAGE_UPLOAD_ENABLED: "true",
  CLOUDINARY_CLOUD_NAME: "synthetic",
  CLOUDINARY_API_KEY: "synthetic",
  CLOUDINARY_API_SECRET: "synthetic",
});
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  if (String(input).startsWith("https://api.cloudinary.com/")) {
    calls++;
    const publicId = init.body.get("public_id");
    return Response.json({
      public_id: publicId,
      resource_type: "image",
      type: "upload",
      format: "webp",
      version: 1,
      secure_url: `https://res.cloudinary.com/synthetic/image/upload/v1/${publicId}.webp`,
    });
  }
  return realFetch(input, init);
};
const receiver = createServer(async (req, res) => {
  assert.equal(req.url, "/api/admin/coffee-images/" + coffeeId);
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  try {
    const result = await service.attach(coffeeId, Buffer.concat(chunks));
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify(result));
  } catch (e) {
    res.writeHead(e.getStatus?.() ?? 500, {
      "content-type": "application/json",
    });
    res.end(JSON.stringify({ message: "Photo rejected; previous photo kept" }));
  }
});
receiver.listen(0, "127.0.0.1");
await once(receiver, "listening");
let api;
try {
  api = await unstable_dev("src/index.ts", {
    config: "wrangler.jsonc",
    local: true,
    port: 0,
    logLevel: "error",
    vars: {
      LAB_ACCESS_TOKEN: token,
      JWT_SECRET: token,
      NODE_PHOTO_ORIGIN: "http://127.0.0.1:" + receiver.address().port,
    },
    experimental: { disableExperimentalWarning: true },
  });
  assert.equal((await api.fetch("/api/health/live")).status, 401);
  const headers = { "x-lab-access": token };
  for (let i = 0; i < 5; i++)
    assert.equal(
      (await api.fetch("/api/health/live", { headers })).status,
      200,
    );
  async function jwt(role) {
    return new SignJWT({
      sub: "synthetic-owner",
      email: "fixture@example.test",
      role,
    })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("15m")
      .sign(new TextEncoder().encode(token));
  }
  const customer = {
    ...headers,
    authorization: "Bearer " + (await jwt("CUSTOMER")),
  };
  assert.equal(
    (
      await api.fetch("/api/admin/coffee-images/" + coffeeId, {
        method: "POST",
        headers: customer,
        body: "bad",
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await api.fetch("/api/customers/other/cart/checkout", {
        method: "POST",
        headers: customer,
        body: "{}",
      })
    ).status,
    403,
  );
  const admin = {
    ...headers,
    authorization: "Bearer " + (await jwt("ADMIN")),
    "content-type": "image/jpeg",
  };
  const path = "/api/admin/coffee-images/" + coffeeId;
  const image = await sharp({
    create: { width: 32, height: 48, channels: 3, background: "#54392b" },
  })
    .jpeg()
    .toBuffer();
  assert.equal(
    (await api.fetch(path, { method: "POST", headers: admin, body: image }))
      .status,
    200,
  );
  assert.equal(calls, 1);
  assert(currentPhoto.startsWith("https://res.cloudinary.com/synthetic/"));
  const kept = currentPhoto;
  assert.equal(
    (
      await api.fetch(path, {
        method: "POST",
        headers: admin,
        body: "not an image",
      })
    ).status,
    400,
  );
  assert.equal(currentPhoto, kept);
  assert.equal(calls, 1);
  console.log(
    JSON.stringify({
      runtime: "local workerd + actual Node CoffeeImageService",
      accessGate: "passed",
      ownership: "passed",
      admin: "passed",
      repeatedRequests: 5,
      validPhoto: "passed",
      invalidPhotoPreservesCurrent: "passed",
      providerCalls: "mocked only",
    }),
  );
} finally {
  if (api) await api.stop();
  receiver.closeAllConnections();
  await new Promise((resolve) => receiver.close(resolve));
  globalThis.fetch = realFetch;
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}
