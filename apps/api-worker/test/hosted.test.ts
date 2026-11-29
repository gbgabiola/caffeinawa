import { expect, test, vi } from "vitest";
import app, { syntheticProvider } from "../src/hosted";
test("hosted entry is inaccessible without the lab secret", async () => {
  expect((await app.request("/api/health/live", {}, {})).status).toBe(401);
});
test("synthetic provider never makes real payment calls", async () => {
  const spy = vi.spyOn(globalThis, "fetch");
  try {
    const created = await syntheticProvider.create(
      JSON.stringify({ orderId: "synthetic", items: [{ name: "Coffee" }] }),
    );
    expect(created.id).toBe("cs_lab_synthetic");
    expect(new URL(created.url).hostname).toBe("checkout.example.test");
    expect(await syntheticProvider.retrieve(created.id)).toMatchObject({
      orderId: "synthetic",
      amount: "0.30",
      currency: "PHP",
    });
    await expect(
      syntheticProvider.create(
        JSON.stringify({
          orderId: "synthetic",
          items: [{ name: "LAB_TIMEOUT" }],
        }),
      ),
    ).rejects.toThrow("Synthetic ambiguous timeout");
    expect(spy).not.toHaveBeenCalled();
  } finally {
    spy.mockRestore();
  }
});
