// Tests: node --test js/app.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  mapsUrl,
  whatsappLink,
  openState,
  stateMessage,
  formatRange,
  buildHoursTable,
  addressQuery
} from "./app.js";
import { STORE, WEEKDAYS } from "./data.js";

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
  assert.equal(openState(STORE.hours, day(0, 18, 0)), "after");
});

test("openState: day without hours returns null", () => {
  const saturday = new Date(2026, 11, 19, 12, 0);
  assert.equal(saturday.getDay(), 6);
  assert.equal(openState(STORE.hours, saturday), null);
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

test("buildHoursTable: seven days, closed day shown as not informed", () => {
  const html = buildHoursTable(STORE.hours);
  assert.equal((html.match(/<tr>/g) || []).length, 7);
  assert.match(html, /Domingo<\/th><td>Não informado/);
  assert.match(html, /Segunda<\/th><td>09:00 às 18:00/);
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
});