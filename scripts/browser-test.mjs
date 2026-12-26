// Real browser checks on the TEST branch. Uses local files; does not publish to main.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const port = 8765;
const url = "http://127.0.0.1:" + port + "/";
const server = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], {
  stdio: ["ignore", "pipe", "pipe"],
});
let browser;
try {
  let reachable = false;
  for (let attempt = 0; attempt < 50; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    try {
      const response = await fetch(url);
      if (response.ok) { reachable = true; break; }
    } catch {}
  }
  assert.ok(reachable, "Could not start local webserver");

  browser = await chromium.launch({ headless: true });
  await mkdir("artifacts", { recursive: true });

  for (const [label, viewport] of [
    ["mobile", { width: 390, height: 844 }],
    ["desktop", { width: 1440, height: 900 }],
  ]) {
    const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.locator("#root h1").waitFor({ state: "visible", timeout: 45000 });
    await page.locator("#root form button[type=submit]").waitFor({ state: "attached" });
    assert.match(await page.locator("#root h1").innerText(), /Corre.*más rápido/);
    assert.ok(await page.locator("#root nav a").count() > 2);
    assert.equal(await page.locator('#metodo a[href="entrenadora-running-online.html"]').count(), 1, "Training service link from method cards");
    assert.equal(await page.locator('#metodo a[href="nutricionista-deportiva-corredores.html"]').count(), 1, "Nutrition service link from method cards");
    assert.ok(await page.locator("#root img[src='race-urban-white.jpg']").count() > 0);
    assert.ok(await page.locator("#root img[src='logo-mark-transparent.png']").count() > 0);
    assert.equal(errors.length, 0, label + ": uncaught browser errors: " + errors.join(" | "));
    const stats = await page.evaluate(() => ({
      loadedCompiledScript: !!document.querySelector('script[src="dist/app.min.js"]'),
      loadedBabel: !!document.querySelector('script[src*="babel"]'),
      viewportWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
    }));
    assert.ok(stats.loadedCompiledScript && !stats.loadedBabel, "Unexpected script loading");
    await page.screenshot({ path: "artifacts/" + label + "-homepage.png", fullPage: true });
    console.log("PASS " + label + " " + JSON.stringify(stats));
    await page.close();
  }
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}
