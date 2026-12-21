// Browser render test: Chromium headless loads index.html and asserts JS populated the DOM.
// Skips when chromium cannot start or dump-dom is blocked (sandbox without network).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";
import { readFileSync } from "node:fs";
import http from "node:http";
import { STORE, GALLERY } from "./data.js";
import { addressQuery, buildHoursTable, instagramUrl, whatsappLink } from "./app.js";

const run = promisify(execFile);
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const BROWSERS = [
  process.env.CHROMIUM,
  "google-chrome",
  "/usr/bin/google-chrome",
  "chromium-browser",
  "/usr/bin/chromium-browser",
  "chromium",
  "/usr/bin/chromium"
].filter(Boolean);

function findBrowser() {
  for (const bin of BROWSERS) {
    try {
      execFileSync(bin, ["--version"], { timeout: 8000, stdio: "pipe" });
      return bin;
    } catch {
      continue;
    }
  }
  return null;
}

const PORT = 8765;
const URL = `http://localhost:${PORT}/index.html`;

function contentType(path) {
  if (path.endsWith(".html")) return "text/html";
  if (path.endsWith(".js")) return "application/javascript";
  if (path.endsWith(".svg")) return "image/svg+xml";
  return "text/plain";
}

test("browser render: page loads and JS populates DOM", async (t) => {
  const browser = findBrowser();
  if (!browser) {
    if (process.env.CI) {
      assert.fail("no headless chromium/chrome found; the render check must not be skipped in CI");
    }
    t.skip("no headless chromium/chrome available in this environment");
    return;
  }

  let server;
  await new Promise((resolve) => {
    server = http.createServer((req, res) => {
      const path = req.url === "/" ? "/index.html" : req.url;
      try {
        const content = readFileSync("." + path);
        res.writeHead(200, { "Content-Type": contentType(path) + "; charset=utf-8" });
        res.end(content);
      } catch {
        res.writeHead(404);
        res.end("not found");
      }
    });
    server.listen(PORT, resolve);
  });

  try {
    let out;
    try {
      ({ stdout: out } = await run(browser, ["--headless", "--no-sandbox", "--disable-gpu", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost", "--dump-dom", URL], { timeout: 15000 }));
    } catch (err) {
      if (process.env.CI) throw err;
      t.skip("chromium dump-dom blocked in this environment (" + (err.code || err.message) + ")");
      return;
    }

    const { street, city, state, zip } = STORE.address;
    const wa = whatsappLink(STORE.phone, "").split("?")[0];
    const ig = instagramUrl(STORE.instagram);

    assert.ok(out.includes(street));
    assert.ok(out.includes(`${city} — ${state}`));
    assert.ok(out.includes(zip));
    assert.match(out, /Aberta agora|Fechada agora|Abre hoje às \d{2}:\d{2}|Consulte os horários pelo Google Maps/);
    assert.ok(out.includes(buildHoursTable(STORE.hours)));
    assert.ok(out.includes(`q=${encodeURIComponent(addressQuery(STORE.address))}`));
    assert.doesNotMatch(out, /storeRating/);
    assert.match(out, new RegExp(`id="whatsBtn"[^>]*href="${escapeRegExp(wa)}\\?text=`));
    assert.doesNotMatch(out, /id="whatsBtn"[^>]*hidden/);
    assert.match(out, new RegExp(`WhatsApp: <a href="${escapeRegExp(wa)}\\?text=`));
    assert.match(out, new RegExp(`Instagram: <a href="${escapeRegExp(ig)}">${escapeRegExp(STORE.instagram)}</a>`));
    assert.match(out, /id="galleryGrid"[^>]*><img src="assets\/galeria\/[\w-]+\.jpg"/);
    assert.equal((out.match(/<img src="assets\/galeria\/[\w-]+\.jpg"/g) || []).length, GALLERY.length);
    assert.match(out, /class="btn maps" id="routeBtn"[^>]*>\s*<svg[^>]*>[\s\S]*?Ver rota no Maps/);
    assert.match(out, new RegExp(`class="btn whatsapp" id="whatsBtn" href="${escapeRegExp(wa)}\\?text=[^"]*">\\s*<svg[^>]*>[\\s\\S]*?Falar no WhatsApp`));
    assert.match(out, new RegExp(`id="galleryInstagram" href="${escapeRegExp(ig)}"`));
    assert.doesNotMatch(out, /id="galleryInstagram"[^>]*hidden/);
  } finally {
    server.close();
  }
});