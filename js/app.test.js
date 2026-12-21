// Tests: node --test js/app.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import {
  mapsUrl,
  whatsappLink,
  instagramUrl,
  openState,
  stateMessage,
  formatRange,
  mapsEmbedUrl,
  buildHoursTable,
  addressQuery,
  galleryHtml
} from "./app.js";
import { STORE, WEEKDAYS, GALLERY } from "./data.js";

const ADDRESS = {
  street: "Rua das Flores, 10",
  district: "Centro",
  city: "Belo Horizonte",
  state: "MG",
  zip: "30100-000"
};

const HOURS = {
  0: ["09:00", "13:00"],
  1: ["09:00", "22:00"],
  2: ["09:00", "22:00"],
  3: ["09:00", "22:00"],
  4: ["09:00", "18:30"],
  5: ["09:00", "18:30"],
  6: ["09:00", "16:00"]
};

test("page uses the accessible Impacto Moda-Calçados SVG logo", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const logoImage = html.match(/<img src="(assets\/logo\.svg)" alt="([^"]+)">/);

  assert.ok(logoImage, "page header should reference the SVG logo");
  assert.equal(logoImage[2], "Impacto Moda-Calçados");

  const logo = readFileSync(new URL(`../${logoImage[1]}`, import.meta.url), "utf8");
  assert.match(logo, /<svg\b[^>]*viewBox="0 0 560 220"/);
  assert.match(logo, /<title[^>]*>Impacto Moda-Calçados<\/title>/);
  assert.match(logo, /moda·calçados/);
  assert.match(logo, /fill="#f4a51c"/);
});

test("brand buttons share one design and readable white text", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const css = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  const rule = (selector) => {
    const start = css.indexOf(selector);
    assert.notEqual(start, -1, `missing CSS rule for ${selector}`);
    const open = css.indexOf("{", start);
    return css.slice(open + 1, css.indexOf("}", open));
  };

  const base = rule(".btn {");
  for (const decl of [
    "min-height: 48px",
    "display: inline-flex",
    "align-items: center",
    "justify-content: center",
    "gap: 8px",
    "padding: 0 20px",
    "border: 1px solid transparent",
    "border-radius: 10px",
    "box-shadow: 0 1px 2px rgba(0, 0, 0, .16)",
    "color: #fff",
    "font-weight: 600",
    "font-size: .92rem"
  ]) {
    assert.ok(base.includes(decl), `.btn should set ${decl}`);
  }
  assert.match(rule(".btn svg {"), /width: 18px; height: 18px;/);

  const brandColors = [];
  for (const brand of ["maps", "whatsapp", "instagram"]) {
    const body = rule(`.btn.${brand} {`);
    const declarations = body.split(";").map((d) => d.trim()).filter(Boolean);
    assert.ok(declarations.every((d) => d.startsWith("background:")), `.btn.${brand} should only set background`);
    brandColors.push(...(body.match(/#[0-9a-f]{6}/gi) || []));
  }
  assert.deepEqual(brandColors.sort(), [
    "#075e54",
    "#188038",
    "#1967d2",
    "#405de6",
    "#833ab4",
    "#947000",
    "#c13584",
    "#c5221f",
    "#d62976"
  ]);

  const hover = rule(".btn.maps:hover, .btn.whatsapp:hover, .btn.instagram:hover {");
  assert.match(hover, /filter: brightness\(\.93\)/);
  assert.match(hover, /box-shadow:/);
  assert.match(
    rule(".btn.maps:active, .btn.whatsapp:active, .btn.instagram:active {"),
    /filter: brightness\(\.86\)/
  );

  const lin = (c) => {
    c /= 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const lum = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  };
  for (const color of brandColors) {
    const ratio = (lum("#ffffff") + 0.05) / (lum(color) + 0.05);
    assert.ok(ratio >= 4.5, `white text on ${color} is ${ratio.toFixed(2)}:1`);
  }

  for (const id of ["routeBtn", "whatsBtn", "galleryInstagram"]) {
    const anchor = html.match(new RegExp(`<a[^>]*id="${id}"[^>]*>[\\s\\S]*?</a>`));
    assert.ok(anchor, `missing anchor #${id}`);
    const fills = [...anchor[0].matchAll(/fill="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(fills.length > 0, `#${id} needs an icon`);
    assert.ok(fills.every((fill) => fill === "currentColor"), `#${id} icon should inherit text color`);
  }
});

// 2026-12-17 is a Thursday (day 4); d offsets days from it.
const day = (d, h, m) => new Date(2026, 11, 17 + d, h, m);

test("openState: open inside the hours", () => {
  assert.equal(openState(HOURS, day(0, 12, 0)), "open");
});

test("openState: before opening and after closing", () => {
  assert.equal(openState(HOURS, day(0, 8, 30)), "before");
  assert.equal(openState(HOURS, day(0, 18, 29)), "open");
  assert.equal(openState(HOURS, day(0, 18, 30)), "after");
});

test("openState: weekend hours are available", () => {
  const saturday = new Date(2026, 11, 19, 15, 59);
  const sunday = new Date(2026, 11, 20, 12, 59);
  assert.equal(saturday.getDay(), 6);
  assert.equal(sunday.getDay(), 0);
  assert.equal(openState(HOURS, saturday), "open");
  assert.equal(openState(HOURS, sunday), "open");
  assert.equal(openState(HOURS, new Date(2026, 11, 19, 16, 0)), "after");
  assert.equal(openState(HOURS, new Date(2026, 11, 20, 13, 0)), "after");
});

test("openState: invalid range must not report open", () => {
  const broken = { ...HOURS, 4: [""] };
  assert.equal(openState(broken, day(0, 12, 0)), null);
  assert.equal(openState({ 4: ["18:00", "09:00"] }, day(0, 12, 0)), null);
  assert.equal(openState({ 4: ["xx", "18:00"] }, day(0, 12, 0)), null);
});

test("stateMessage: message per situation and with no range", () => {
  assert.equal(stateMessage("open", ["09:00", "18:00"]), "Aberta agora");
  assert.equal(stateMessage("before", ["09:00", "18:00"]), "Abre hoje às 09:00");
  assert.equal(stateMessage("closed", null), "Fechada agora");
  assert.equal(stateMessage(null, null), null);
});

test("formatRange: closed day and day with hours", () => {
  assert.equal(formatRange(null), "Não informado");
  assert.equal(formatRange(["09:00", "18:00"]), "09:00 às 18:00");
});

test("mapsEmbedUrl: builds the embed url with an encoded, whole query", () => {
  assert.equal(
    mapsEmbedUrl("Impacto Modas, Rua Benedito Valadares, 324, Pará de Minas - MG"),
    "https://maps.google.com/maps?q=Impacto%20Modas%2C%20Rua%20Benedito%20Valadares%2C%20324%2C%20Par%C3%A1%20de%20Minas%20-%20MG&output=embed"
  );
  assert.match(mapsEmbedUrl(addressQuery(ADDRESS)), /maps\.google\.com\/maps\?q=/);
  assert.match(mapsEmbedUrl(addressQuery(ADDRESS)), /output=embed$/);
});

test("mapsEmbedUrl: empty, blank or missing query yields no url", () => {
  // An empty q= would load Google Maps with no place, so it must yield "" and the
  // caller drops the iframe instead of shipping a useless frame.
  assert.equal(mapsEmbedUrl(""), "");
  assert.equal(mapsEmbedUrl("   "), "");
  assert.equal(mapsEmbedUrl(undefined), "");
  assert.equal(mapsEmbedUrl(null), "");
});

test("buildHoursTable: seven days sorted Monday to Sunday with confirmed hours", () => {
  const html = buildHoursTable(HOURS);
  assert.equal((html.match(/<tr>/g) || []).length, 7);
  assert.ok(html.indexOf("Segunda") < html.indexOf("Terça"));
  assert.ok(html.indexOf("Terça") < html.indexOf("Quarta"));
  assert.ok(html.indexOf("Quarta") < html.indexOf("Quinta"));
  assert.ok(html.indexOf("Quinta") < html.indexOf("Sexta"));
  assert.ok(html.indexOf("Sexta") < html.indexOf("Sábado"));
  assert.ok(html.indexOf("Sábado") < html.indexOf("Domingo"));
  assert.match(html, /Segunda<\/th><td>09:00 às 22:00/);
  assert.match(html, /Quinta<\/th><td>09:00 às 18:30/);
  assert.match(html, /Sábado<\/th><td>09:00 às 16:00/);
  assert.match(html, /Domingo<\/th><td>09:00 às 13:00/);
});

test("whatsappLink: valid, empty and junk become null", () => {
  assert.equal(
    whatsappLink("(31) 99999-9999", "Oi"),
    "https://wa.me/5531999999999?text=Oi"
  );
  // Already international (55 + national, 13 digits): keep as-is.
  assert.equal(whatsappLink("5531999999999", "Oi"), "https://wa.me/5531999999999?text=Oi");
  // National number whose DDD is 55 (11 digits): must not double the country code.
  assert.equal(whatsappLink("(55) 99999-9999", "Oi"), "https://wa.me/5555999999999?text=Oi");
  assert.equal(whatsappLink("", "Oi"), null);
  assert.equal(whatsappLink("abc", "Oi"), null);
  assert.equal(whatsappLink(undefined, "Oi"), null);
});

test("instagramUrl: handle with or without @ becomes a profile url", () => {
  assert.equal(
    instagramUrl("@impactomodasparademinas"),
    "https://www.instagram.com/impactomodasparademinas"
  );
  assert.equal(
    instagramUrl("impactomodasparademinas"),
    "https://www.instagram.com/impactomodasparademinas"
  );
  assert.equal(
    instagramUrl("  @impactomodasparademinas  "),
    "https://www.instagram.com/impactomodasparademinas"
  );
});

test("instagramUrl: empty, blank or junk becomes null", () => {
  assert.equal(instagramUrl(""), null);
  assert.equal(instagramUrl("   "), null);
  assert.equal(instagramUrl(undefined), null);
  assert.equal(instagramUrl(null), null);
  assert.equal(instagramUrl("@impacto/moda"), null);
  assert.equal(instagramUrl("https://instagram.com/impacto"), null);
});

test("store contact data produces a WhatsApp link and an Instagram url", () => {
  assert.equal(
    whatsappLink("+55 37 9994-1383", "Oi"),
    "https://wa.me/553799941383?text=Oi"
  );
  assert.equal(
    instagramUrl("@impactomodasparademinas"),
    "https://www.instagram.com/impactomodasparademinas"
  );
});

test("mapsUrl: query is encoded", () => {
  assert.equal(
    mapsUrl("Rua A, 100 - Centro"),
    "https://www.google.com/maps/search/?api=1&query=Rua%20A%2C%20100%20-%20Centro"
  );
  assert.match(mapsUrl(addressQuery(ADDRESS)), /maps\/search/);
});

test("addressQuery: builds Maps query from central address", () => {
  assert.equal(
    addressQuery(ADDRESS),
    "Rua das Flores, 10, Centro, Belo Horizonte - MG, 30100-000 Brasil"
  );
});

test("data: hours and gallery keep a usable shape", () => {
  assert.equal(WEEKDAYS.length, 7);
  assert.ok(STORE.category.trim().length > 0);
  assert.equal(STORE.mapsQuery, undefined);
  assert.equal(STORE.rating, undefined);
  assert.equal(STORE.reviewCount, undefined);
  for (const [day, range] of Object.entries(STORE.hours)) {
    assert.match(day, /^[0-6]$/);
    if (range === null) continue;
    assert.equal(range.length, 2);
    assert.match(range[0], /^\d{2}:\d{2}$/);
    assert.match(range[1], /^\d{2}:\d{2}$/);
  }
});

test("galleryHtml: one lazy image per photo, empty list renders nothing", () => {
  assert.equal(galleryHtml([]), "");
  const photos = [
    { src: "assets/galeria/loja.jpg", alt: "Fachada da loja" },
    { src: "assets/galeria/vitrine.jpg", alt: "Vitrine" }
  ];
  const html = galleryHtml(photos);
  assert.equal((html.match(/<img /g) || []).length, photos.length);
  assert.match(html, /<img src="assets\/galeria\/loja\.jpg" alt="Fachada da loja" loading="lazy"/);
});

test("gallery data: every photo exists and has alt text", () => {
  assert.ok(GALLERY.length > 0);
  for (const { src, alt } of GALLERY) {
    assert.ok(alt.trim().length > 0, `${src} needs alt text`);
    assert.match(src, /^assets\/galeria\/[\w-]+\.jpg$/);
    assert.ok(statSync(new URL(`../${src}`, import.meta.url)).size > 0, `${src} is missing`);
  }
});