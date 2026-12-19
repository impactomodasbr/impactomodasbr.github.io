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

// 2026-12-17 is a Thursday (day 4); d offsets days from it.
const day = (d, h, m) => new Date(2026, 11, 17 + d, h, m);

test("openState: open inside the hours", () => {
  assert.equal(openState(STORE.hours, day(0, 12, 0)), "open");
});

test("openState: before opening and after closing", () => {
  assert.equal(openState(STORE.hours, day(0, 8, 30)), "before");
  assert.equal(openState(STORE.hours, day(0, 18, 29)), "open");
  assert.equal(openState(STORE.hours, day(0, 18, 30)), "after");
});

test("openState: weekend hours are available", () => {
  const saturday = new Date(2026, 11, 19, 15, 59);
  const sunday = new Date(2026, 11, 20, 12, 59);
  assert.equal(saturday.getDay(), 6);
  assert.equal(sunday.getDay(), 0);
  assert.equal(openState(STORE.hours, saturday), "open");
  assert.equal(openState(STORE.hours, sunday), "open");
  assert.equal(openState(STORE.hours, new Date(2026, 11, 19, 16, 0)), "after");
  assert.equal(openState(STORE.hours, new Date(2026, 11, 20, 13, 0)), "after");
});

test("openState: invalid range must not report open", () => {
  const broken = { ...STORE.hours, 4: [""] };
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
  assert.match(mapsEmbedUrl(addressQuery(STORE.address)), /maps\.google\.com\/maps\?q=/);
  assert.match(mapsEmbedUrl(addressQuery(STORE.address)), /output=embed$/);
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
  const html = buildHoursTable(STORE.hours);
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
    whatsappLink(STORE.phone, "Oi"),
    "https://wa.me/553799941383?text=Oi"
  );
  assert.equal(
    instagramUrl(STORE.instagram),
    "https://www.instagram.com/impactomodasparademinas"
  );
});

test("mapsUrl: query is encoded", () => {
  assert.equal(
    mapsUrl("Rua A, 100 - Centro"),
    "https://www.google.com/maps/search/?api=1&query=Rua%20A%2C%20100%20-%20Centro"
  );
  assert.match(mapsUrl(addressQuery(STORE.address)), /maps\/search/);
});

test("addressQuery: builds Maps query from central address", () => {
  assert.equal(
    addressQuery(STORE.address),
    "Rua Benedito Valadares, 324, Centro, Pará de Minas - MG, 35660-630 Brasil"
  );
});

test("data: a week always has seven hour entries", () => {
  assert.equal(Object.keys(STORE.hours).length, 7);
  assert.equal(WEEKDAYS.length, 7);
  assert.equal(STORE.category, "Moda e calçados");
  assert.equal(STORE.mapsQuery, undefined);
  assert.equal(STORE.rating, undefined);
  assert.equal(STORE.reviewCount, undefined);
  assert.deepEqual(STORE.hours, {
    0: ["09:00", "13:00"],
    1: ["09:00", "22:00"],
    2: ["09:00", "22:00"],
    3: ["09:00", "22:00"],
    4: ["09:00", "18:30"],
    5: ["09:00", "18:30"],
    6: ["09:00", "16:00"]
  });
});

test("galleryHtml: one lazy image per photo, empty list renders nothing", () => {
  assert.equal(galleryHtml([]), "");
  const html = galleryHtml(GALLERY);
  assert.equal((html.match(/<img /g) || []).length, GALLERY.length);
  assert.match(html, /<img src="assets\/galeria\/fachada\.jpg" alt="Fachada da Impacto Modas[^"]*" loading="lazy"/);
});

test("gallery data: every photo exists and has alt text", () => {
  assert.ok(GALLERY.length > 0);
  for (const { src, alt } of GALLERY) {
    assert.ok(alt.trim().length > 0, `${src} needs alt text`);
    assert.match(src, /^assets\/galeria\/[\w-]+\.jpg$/);
    assert.ok(statSync(new URL(`../${src}`, import.meta.url)).size > 0, `${src} is missing`);
  }
});