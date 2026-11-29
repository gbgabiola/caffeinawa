import { COFFEE_IMAGE_MAX_BYTES } from "@caffeinawa/types";
import { Failure } from "./commerce";
import { readBounded } from "./security";
export async function forwardPhoto(
  request: Request,
  coffeeId: string,
  origin: string | undefined,
  fetcher: typeof fetch = fetch,
) {
  // Lab has no production proxy capability: only the explicitly configured loopback receiver.
  if (!origin || !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin))
    throw new Failure(503, "NODE_PHOTO_UNAVAILABLE");
  if (!/^[0-9a-f-]{36}$/i.test(coffeeId))
    throw new Failure(400, "INVALID_COFFEE_ID");
  const bytes = await readBounded(request, COFFEE_IMAGE_MAX_BYTES);
  try {
    const response = await fetcher(
      `${origin}/api/admin/coffees/${encodeURIComponent(coffeeId)}/image`,
      {
        method: "POST",
        headers: {
          authorization: request.headers.get("authorization") ?? "",
          "content-type":
            request.headers.get("content-type") ?? "application/octet-stream",
        },
        body: bytes,
        redirect: "manual",
        signal: AbortSignal.timeout(15000),
      },
    );
    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel();
      throw new Error("Redirect refused");
    }
    const output = await readBounded(
      new Request("http://response", {
        method: "POST",
        body: response.body,
        duplex: "half",
      } as RequestInit),
      65536,
    );
    return new Response(output, {
      status: response.status,
      headers: {
        "content-type":
          response.headers.get("content-type") ?? "application/json",
        "cache-control": "no-store",
      },
    });
  } catch {
    throw new Failure(502, "PHOTO_UPLOAD_UNCERTAIN");
  }
}
