import { expect, test } from "vitest";
import { readFileSync } from "node:fs";
test("experiment stays noindex and has a SPA fallback", () => {
  expect(readFileSync("index.html", "utf8")).toContain("noindex,nofollow");
  expect(readFileSync("public/_redirects", "utf8")).toContain(
    "/index.html 200",
  );
});
