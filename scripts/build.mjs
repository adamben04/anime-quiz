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

// Rewrite index.html to point to single bundled app.js
let html = fs.readFileSync(path.join(root, "index.html"), "utf8");
html = html.replace('<script type="module" src="./js/main.js"></script>', '<script type="module" src="./app.js"></script>');
fs.writeFileSync(path.join(dist, "index.html"), html);

// Rewrite service-worker.js APP_SHELL to cache the bundled app.js instead of 18 individual modules
let sw = fs.readFileSync(path.join(root, "service-worker.js"), "utf8");
sw = sw.replace(
  /const APP_SHELL = \[[\s\S]*?\];/,
  `const APP_SHELL = [
  "./",
  "./index.html",
  "./shows.html",
  "./styles.css",
  "./app.js",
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
