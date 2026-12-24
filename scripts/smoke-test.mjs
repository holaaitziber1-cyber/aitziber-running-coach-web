// Non-network smoke test of the generated page inside a browser-like DOM.
// This does NOT submit forms or publish the branch.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";
import React from "react";

const html = await readFile("index.html", "utf8");
const bundle = await readFile("dist/app.min.js", "utf8");
assert.match(html, /react\.production\.min\.js/);
assert.match(html, /react-dom\.production\.min\.js/);
assert.match(html, /<script defer src="dist\/app\.min\.js"><\/script>/);
assert.doesNotMatch(html, /text\/babel|@babel\/standalone|react\.development\.js/);
assert.ok(bundle.length > 2000, "Compiled JS must be nonempty");
assert.match(html, /<link rel="canonical" href="https:\/\/aitziberrunningcoach\.es\/"/);
assert.match(html, /id="seo-fallback"/);

const dom = new JSDOM(html, {
  url: "https://aitziberrunningcoach.es/",
  runScripts: "outside-only",
  pretendToBeVisual: true,
});
const { window } = dom;
globalThis.window = window;
globalThis.document = window.document;
globalThis.HTMLElement = window.HTMLElement;
globalThis.Node = window.Node;
Object.defineProperty(globalThis, "navigator", { value: window.navigator, configurable: true });

window.React = React;
const reactDOMClient = await import("react-dom/client");
let mountedReactRoot;
window.ReactDOM = {
  createRoot: (...args) => {
    mountedReactRoot = reactDOMClient.createRoot(...args);
    return mountedReactRoot;
  },
};
window.eval(bundle);

const root = window.document.getElementById("root");
let rendered = false;
for (let i = 0; i < 30; i++) {
  await new Promise((resolve) => setTimeout(resolve, 100));
  if (root.querySelector("h1") && root.querySelector("form")) {
    rendered = true;
    break;
  }
}
assert.ok(rendered, "Hero and contact form should render without runtime Babel");
assert.match(root.querySelector("h1").textContent, /Corre.*más rápido/);
assert.ok(root.querySelectorAll("nav a").length > 2, "Navigation links must render");
assert.ok(root.querySelector("img[src='race-urban-white.jpg']"), "Hero photo must remain");
assert.ok(root.querySelector("img[src='logo-mark-transparent.png']"), "Logo must remain");
assert.ok(root.querySelector("form button[type='submit']"), "Contact form submit button must remain");
assert.ok(root.querySelector("a[href*='entrenadora-running-online.html']"), "SEO service link must remain");
console.log("PASS: Hero, images, navigation, contact form, service links and SEO fallback are present.");
// Let effects finish, then unmount React before closing the DOM test environment.
await new Promise((resolve) => setTimeout(resolve, 200));
const { flushSync } = await import("react-dom");
flushSync(() => mountedReactRoot.unmount());
window.close();
