import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, sep, extname } from "node:path";
import { once } from "node:events";
import { chromium } from "playwright";
const root = resolve("dist");
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(
      new URL(req.url, "http://localhost").pathname,
    );
    let path = resolve(root, "." + pathname);
    if (path !== root && !path.startsWith(root + sep)) {
      res.writeHead(404).end();
      return;
    }
    if (!extname(path)) path = resolve(root, "index.html");
    const bytes = await readFile(path);
    res.setHeader(
      "content-type",
      {
        ".html": "text/html",
        ".js": "text/javascript",
        ".css": "text/css",
        ".webp": "image/webp",
        ".ico": "image/x-icon",
      }[extname(path)] ?? "application/octet-stream",
    );
    res.end(bytes);
  } catch {
    res.writeHead(404).end();
  }
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const base = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({ headless: true });
const errors = [];
try {
  for (const scheme of ["light", "dark"]) {
    const context = await browser.newContext({
      colorScheme: scheme,
      viewport: { width: 320, height: 800 },
    });
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    for (const [path, title] of [
      ["/", "Caffeinawa"],
      ["/menu/", "Menu preview"],
      ["/admin/", "Admin preview"],
      ["/missing/", "Page not found"],
    ]) {
      await page.goto(base + path);
      await page.getByRole("heading", { name: title, exact: true }).waitFor();
      await page.waitForFunction(
        (s) => document.documentElement.dataset.theme === s,
        scheme,
      );
      assert(
        await page
          .locator(".brand-logo")
          .evaluate((img) => img.complete && img.naturalWidth > 0),
      );
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    await page.goto(base + "/menu/");
    const toggle = page.getByRole("button", { name: "Dark mode", exact: true });
    await toggle.focus();
    await page.keyboard.press("Space");
    const next = scheme === "light" ? "dark" : "light";
    await page.waitForFunction(
      (s) => document.documentElement.dataset.theme === s,
      next,
    );
    await page.reload();
    await page.waitForFunction(
      (s) => document.documentElement.dataset.theme === s,
      next,
    );
    const other = await context.newPage();
    await other.goto(base + "/");
    await other.waitForFunction(
      (s) => document.documentElement.dataset.theme === s,
      next,
    );
    await other.getByRole("button", { name: "Dark mode", exact: true }).click();
    await page.waitForFunction(
      (s) => document.documentElement.dataset.theme === s,
      scheme,
    );
    await context.close();
  }
  const system = await browser.newContext({ colorScheme: "light" });
  const p = await system.newPage();
  await p.goto(base);
  await p.waitForFunction(
    () => document.documentElement.dataset.theme === "light",
  );
  await p.emulateMedia({ colorScheme: "dark" });
  await p.waitForFunction(
    () => document.documentElement.dataset.theme === "dark",
  );
  await system.close();
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify({
      deepLinkScenarios: 8,
      mobileOverflow: "passed",
      systemTheme: "passed",
      keyboardToggle: "passed",
      persistence: "passed",
      crossTab: "passed",
      scriptErrors: errors,
    }),
  );
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
