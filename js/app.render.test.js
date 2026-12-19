// Browser render test: Chromium headless loads index.html and asserts JS populated the DOM.
// Skips when chromium cannot start or dump-dom is blocked (sandbox without network).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";
import { readFileSync } from "node:fs";
import http from "node:http";

const run = promisify(execFile);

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

    assert.match(out, /Rua Benedito Valadares, 324/);
    assert.match(out, /Pará de Minas — MG/);
    assert.match(out, /35660-630/);
    assert.match(out, /Aberta agora|Fechada agora|Consulte os horários pelo Google Maps/);
    assert.match(out, /Domingo<\/th>/);
    assert.match(out, /Segunda<\/th>/);
    assert.match(out, /Sábado<\/th>/);
    assert.ok(out.indexOf("Segunda</th>") < out.indexOf("Domingo</th>"));
    assert.match(out, /Segunda<\/th><td>09:00 às 22:00/);
    assert.match(out, /Domingo<\/th><td>09:00 às 13:00/);
    assert.match(out, /<img class="hero-photo" src="assets\/galeria\/fachada\.jpg" alt="Fachada da Impacto Modas[^"]*"/);
    assert.match(out, /id="mapsEmbed"[^>]*src="https:\/\/maps\.google\.com\/maps\?q=Rua%20Benedito%20Valadares/);
    assert.doesNotMatch(out, /storeRating/);
    assert.match(out, /id="whatsBtn"[^>]*href="https:\/\/wa\.me\/553799941383\?text=/);
    assert.doesNotMatch(out, /id="whatsBtn"[^>]*hidden/);
    assert.match(out, /id="contactInfo"[^>]*>[\s\S]*WhatsApp: <a href="https:\/\/wa\.me\/553799941383/);
    assert.match(out, /Instagram: <a href="https:\/\/www\.instagram\.com\/impactomodasparademinas">@impactomodasparademinas<\/a>/);
    assert.match(out, /id="galleryGrid"[^>]*><img src="assets\/galeria\/fachada\.jpg"/);
    assert.equal((out.match(/<img src="assets\/galeria\/[\w-]+\.jpg"/g) || []).length, 6);
    assert.match(out, /class="btn maps" id="routeBtn"[^>]*>\s*<svg[^>]*>[\s\S]*?Ver rota no Maps/);
    assert.match(out, /class="btn whatsapp" id="whatsBtn" href="https:\/\/wa\.me\/553799941383\?text=[^"]*">\s*<svg[^>]*>[\s\S]*?Falar no WhatsApp/);
    assert.match(out, /class="btn instagram gallery-cta" id="galleryInstagram" href="https:\/\/www\.instagram\.com\/impactomodasparademinas">\s*<svg[^>]*>[\s\S]*?Veja mais fotos no Instagram\s*<\/a>/);
    assert.doesNotMatch(out, /id="galleryInstagram"[^>]*hidden/);
  } finally {
    server.close();
  }
});