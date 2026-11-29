import { argon2Verify } from "hash-wasm";
import { gate, readBounded } from "./security";
export default {
  async fetch(request: Request, env: { LAB_ACCESS_TOKEN: string }) {
    try {
      await gate(
        request.headers.get("x-lab-access") ?? undefined,
        env.LAB_ACCESS_TOKEN,
      );
    } catch {
      return new Response("Unauthorized", { status: 401 });
    }
    const { hash, password } = JSON.parse(
      new TextDecoder().decode(await readBounded(request, 4096)),
    );
    // Probe accepts only the existing library's synthetic default parameters.
    if (
      typeof hash !== "string" ||
      !hash.startsWith("$argon2id$v=19$") ||
      !["m=65536,p=4,t=3", "m=65536,t=3,p=4"].includes(hash.split("$")[3]) ||
      password !== "synthetic-feasibility-password"
    )
      return new Response("Invalid fixture", { status: 400 });
    const start = performance.now();
    try {
      const canonical = hash.split("$");
      canonical[3] = "m=65536,t=3,p=4";
      const verified = await argon2Verify({
        password,
        hash: canonical.join("$"),
      });
      return Response.json({
        supported: true,
        verified,
        elapsedMs: performance.now() - start,
      });
    } catch (error) {
      return Response.json({
        supported: false,
        reason:
          error instanceof Error &&
          /WebAssembly|Wasm|wasm code/i.test(error.message)
            ? "WASM_RUNTIME_UNAVAILABLE"
            : "ARGON2_LIBRARY_INCOMPATIBLE",
        elapsedMs: performance.now() - start,
      });
    }
  },
};
