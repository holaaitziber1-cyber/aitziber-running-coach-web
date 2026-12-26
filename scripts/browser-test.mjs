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

  // Commercial contact funnels are tested with synthetic data only.
  // The form request is intercepted, so no message reaches the real inbox.
  const contactPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  let formPost = null;
  await contactPage.route("https://api.web3forms.com/submit", async (route) => {
    formPost = route.request().postData();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true }),
    });
  });
  for (const [service, expected, origin, sourceLabel, landing] of [
    ["entreno", "Sólo entrenamiento", "pagina-entrenamiento", "Página de entrenamiento online", "entrenadora-running-online.html"],
    ["nutri", "Sólo nutrición", "pagina-nutricion", "Página de nutrición deportiva", "nutricionista-deportiva-corredores.html"],
  ]) {
    const target = "index.html?servicio=" + service + "&origen=" + origin + "#contacto";
    await contactPage.goto(url + landing, { waitUntil: "domcontentloaded" });
    assert.ok(await contactPage.locator('a[href="' + target + '"]').count() >= 2,
      landing + ": service CTA should lead to tagged contact form");
    await contactPage.locator('a[href="' + target + '"]').first().click();
    await contactPage.locator('#root form input[name="interes"]').waitFor({ state: "attached", timeout: 45000 });
    assert.equal(new URL(contactPage.url()).searchParams.get("origen"), origin);
    assert.equal(await contactPage.locator('#root form input[name="interes"]').inputValue(), expected);
    assert.equal(await contactPage.locator('#root form input[name="origen_consulta"]').inputValue(), sourceLabel);
    assert.match(await contactPage.locator('#root form input[name="subject"]').inputValue(), /Nueva consulta web/);
    assert.equal(await contactPage.locator('#root form button[aria-pressed="true"]').filter({ hasText: expected }).count(), 1);
    await contactPage.waitForFunction(() => window.scrollY > 50, null, { timeout: 15000 });
    await contactPage.locator('#root form input[name="nombre"]').fill("Prueba");
    await contactPage.locator('#root form input[name="email"]').fill("prueba@example.invalid");
    await contactPage.locator('#root form input[name="telefono"]').fill("600000000");
    await contactPage.locator('#root form textarea[name="mensaje"]').fill("Mensaje de prueba automatizada sin información real.");
    await contactPage.locator('#root form input[name="aceptacion_privacidad"]').check();
    formPost = null;
    await contactPage.locator('#root form button[type="submit"]').click();
    await contactPage.locator("#root").getByText("Recibido. Te respondo en menos de 24 horas.").waitFor();
    assert.ok(formPost && formPost.includes(sourceLabel), "Source label must be sent to provider");
    assert.ok(formPost.includes('name="origen_consulta"'), "Source field must be part of POST");
    assert.ok(formPost.includes(expected), "Service selection must be part of POST");
    assert.ok(formPost.includes('name="subject"'), "Inbox message must include a subject");
    console.log("PASS tagged form POST (mocked): " + landing + " -> " + sourceLabel);
  }
  await contactPage.goto(url + "index.html#contacto", { waitUntil: "domcontentloaded" });
  await contactPage.locator('#root form input[name="origen_consulta"]').waitFor({ state: "attached", timeout: 45000 });
  assert.equal(await contactPage.locator('#root form input[name="origen_consulta"]').inputValue(),
    "Portada / acceso sin origen identificado");
  await contactPage.close();

  // Check visible trust evidence and navigation from the two service pages.
  for (const [label, viewport] of [
    ["mobile", { width: 390, height: 844 }],
    ["desktop", { width: 1440, height: 900 }],
  ]) {
    const page = await browser.newPage({ viewport });
    for (const landing of ["entrenadora-running-online.html", "nutricionista-deportiva-corredores.html"]) {
      await page.goto(url + landing, { waitUntil: "domcontentloaded" });
      assert.equal(await page.locator('a[href="index.html#testimonios"]').count(), 1,
        landing + ": published testimonials link");
      assert.equal(await page.locator('a[href*="redentrenadores.com/entrenador-personal/aitziber-mendibil-cortes-online"]').count(), 1,
        landing + ": external professional profile");
      assert.ok(await page.locator(".svc-faq details").count() >= 7, landing + ": useful FAQs");
      assert.ok(await page.locator("h1").isVisible(), landing + ": visible primary headline");
      const dims = await page.evaluate(() => ({
        viewport: window.innerWidth,
        pageWidth: document.documentElement.scrollWidth,
      }));
      assert.ok(dims.pageWidth <= dims.viewport + 2, landing + ": unexpected horizontal overflow " + JSON.stringify(dims));
      console.log("PASS trust links: " + landing + " / " + label);
    }
    await page.close();
  }
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}
