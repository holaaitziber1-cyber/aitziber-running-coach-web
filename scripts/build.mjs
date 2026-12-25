// Production build for Aitziber Running Coach.
// Runs on the isolated mejora-velocidad branch; it never touches main.
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { transform } from "esbuild";

const template = await readFile("scripts/index.template.html", "utf8");
const jsxTag = /<script\s+type="text\/babel"\s+src="([^"]+\.jsx)"\s*><\/script>\s*/g;
const names = [...template.matchAll(jsxTag)].map((m) => m[1]);

if (names.length !== 19 || names.at(-1) !== "App.jsx") {
  throw new Error("Unexpected JSX script list: refusing to risk the live page.");
}
if (!template.includes("react.production.min.js") || !template.includes("react-dom.production.min.js")) {
  throw new Error("The template must reference the pinned React production builds.");
}
if (new Set(names).size !== names.length || names.some((n) => n.includes("..") || n.includes("/"))) {
  throw new Error("Unsafe or duplicate JSX source file in the HTML template.");
}

// Preserve exactly the current script order and browser global references.
const chunks = [];
for (const name of names) {
  chunks.push(";\n/* SOURCE: " + name + " */\n" + await readFile(resolve(name), "utf8") + "\n");
}
const { code, warnings } = await transform(chunks.join("\n"), {
  loader: "jsx",
  jsx: "transform",
  jsxFactory: "React.createElement",
  jsxFragment: "React.Fragment",
  target: "es2019",
  minify: true,
  charset: "utf8",
  legalComments: "none",
  sourcefile: "aitziber-site.jsx",
});
if (warnings.length) console.warn(warnings);
if (code.length < 1000) throw new Error("Unexpectedly small compiled bundle");

await mkdir("dist", { recursive: true });
await writeFile("dist/app.min.js", code, "utf8");

// The first JSX script becomes one deferred compiled script. The other JSX
// script tags, and Babel Standalone, are removed from the deployed HTML.
let inserted = false;
let html = template.replace(jsxTag, () => {
  if (inserted) return "";
  inserted = true;
  return '<script defer src="dist/app.min.js"></script>\n';
});
const babelScript = /<script\s+src="https:\/\/unpkg\.com\/@babel\/standalone@7\.29\.0\/babel\.min\.js"[^>]*><\/script>\s*/;
if (!inserted || !babelScript.test(html)) throw new Error("Could not safely replace runtime Babel");
html = html.replace(babelScript, "");
if (html.includes('type="text/babel"') || html.includes("@babel/standalone")) {
  throw new Error("Uncompiled JSX script remains in output HTML");
}
await writeFile("index.html", html, "utf8");

console.log("Built 19 JSX components into dist/app.min.js (" + Buffer.byteLength(code) + " bytes)");
console.log("Replaced browser-side Babel with one compiled deferred script.");
