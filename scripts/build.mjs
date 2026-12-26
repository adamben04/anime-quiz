// Zero-friction production bundler: keeps source files pure ES modules locally,
// emits a single minified dist/app.js + dist/styles.css for GitHub Pages.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = path.resolve(import.meta.dirname, "..");
const dist = path.join(root, "dist");

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

// Bundle & minify JS + CSS via esbuild (no permanent node_modules needed).
const isWin = process.platform === "win32";
const esbuildBin = isWin ? "npx.cmd" : "npx";
execFileSync(esbuildBin, [
  "--yes", "esbuild",
  path.join(root, "js/main.js"),
  "--bundle", "--minify", "--format=esm",
  `--outfile=${path.join(dist, "app.js")}`,
], { stdio: "inherit", shell: isWin });

execFileSync(esbuildBin, [
  "--yes", "esbuild",
  path.join(root, "styles.css"),
  "--minify",
  `--outfile=${path.join(dist, "styles.css")}`,
], { stdio: "inherit", shell: isWin });

// Copy static files
for (const file of ["shows.html", "manifest.webmanifest"]) {
  fs.copyFileSync(path.join(root, file), path.join(dist, file));
}
fs.cpSync(path.join(root, "icons"), path.join(dist, "icons"), { recursive: true });

// Extract CACHE_VERSION so dist/index.html busts cached CSS/JS atomically on every deploy.
const swSrc = fs.readFileSync(path.join(root, "service-worker.js"), "utf8");
const verMatch = swSrc.match(/const CACHE_VERSION = "([^"]+)";/);
const ver = verMatch ? verMatch[1] : String(Date.now());

// Rewrite index.html to point to single bundled app.js & versioned styles.css
let html = fs.readFileSync(path.join(root, "index.html"), "utf8");
html = html.replace('<link rel="stylesheet" href="./styles.css">', `<link rel="stylesheet" href="./styles.css?v=${ver}">`);
html = html.replace('<script type="module" src="./js/main.js"></script>', `<script type="module" src="./app.js?v=${ver}"></script>`);
fs.writeFileSync(path.join(dist, "index.html"), html);

// Rewrite service-worker.js APP_SHELL to cache the exact versioned bundle URLs
let sw = swSrc.replace(
  /const APP_SHELL = \[[\s\S]*?\];/,
  `const APP_SHELL = [
  "./",
  "./index.html",
  "./shows.html",
  "./styles.css?v=${ver}",
  "./app.js?v=${ver}",
  "./manifest.webmanifest",
  "./icons/icon-192.svg",
  "./icons/icon-512.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png",
];`
);
fs.writeFileSync(path.join(dist, "service-worker.js"), sw);

const jsSize = fs.statSync(path.join(dist, "app.js")).size;
const cssSize = fs.statSync(path.join(dist, "styles.css")).size;
console.log(`Built dist/ — app.js: ${(jsSize / 1024).toFixed(1)} KB, styles.css: ${(cssSize / 1024).toFixed(1)} KB`);
