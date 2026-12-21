import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { FORM_LABELS, buildPatch, loadData } from "./update-store-data.mjs";
import { applyPatch, normalizePatch, renderDataFile, validatePatch } from "../js/store-data.js";

const ISSUE_BODY = `### WhatsApp / telefone

+55 37 98888-7777

### Instagram

_No response_

### Rua

Rua das Flores, 10

### Bairro

Centro

### Cidade

Belo Horizonte

### Estado (UF)

mg

### CEP

30100000

### Segunda-feira

9:00-18:00

### Terça-feira

fechado

### Quarta-feira

_No response_

### Quinta-feira

_No response_

### Sexta-feira

_No response_

### Sábado

_No response_

### Domingo

_No response_

### Confirmação

- [X] Aplicar estes dados no site agora
`;

const CURRENT_DATA = new URL("../js/data.js", import.meta.url);

test("issue template labels match the parser", () => {
  const template = readFileSync(new URL("../.github/ISSUE_TEMPLATE/dados-da-loja.yml", import.meta.url), "utf8");
  const labels = [...template.matchAll(/^ {6}label: (.+)$/gm)].map(([, label]) => label.trim());
  assert.deepEqual(labels.filter((label) => label !== "Confirmação"), FORM_LABELS);
});

test("buildPatch: only filled fields become a patch", () => {
  assert.deepEqual(normalizePatch(buildPatch(ISSUE_BODY)), {
    phone: "+55 37 98888-7777",
    address: {
      street: "Rua das Flores, 10",
      district: "Centro",
      city: "Belo Horizonte",
      state: "MG",
      zip: "30100-000"
    },
    hours: { 1: ["09:00", "18:00"], 2: null }
  });
});

test("buildPatch: blank issue has no patch", () => {
  const body = "### WhatsApp / telefone\n\n_No response_\n\n### Segunda-feira\n\n_No response_\n";
  assert.deepEqual(buildPatch(body), {});
});

test("buildPatch: bad hours are rejected with the field name", () => {
  assert.throws(
    () => buildPatch("### Segunda-feira\n\n09:00\n"),
    /Segunda-feira/
  );
  assert.throws(
    () => buildPatch("### Segunda-feira\n\n22:00-09:00\n"),
    /Segunda-feira/
  );
  assert.throws(
    () => buildPatch("### Segunda-feira\n\n09:00-25:00\n"),
    /Segunda-feira/
  );
});

test("validatePatch: flags bad phone, instagram, state and zip", () => {
  const errors = validatePatch(
    normalizePatch({
      phone: "123",
      instagram: "https://instagram.com/loja",
      address: { state: "mga", zip: "3010" }
    })
  );
  assert.equal(errors.length, 4);
  assert.deepEqual(
    validatePatch(normalizePatch({ phone: "(37) 99999-9999", instagram: "@loja", address: { state: "mg", zip: "30100000" } })),
    []
  );
});

test("validatePatch: flags empty fields and bad hours", () => {
  const errors = validatePatch(
    normalizePatch({
      phone: "",
      instagram: "",
      address: { street: "", state: "", zip: "" },
      hours: { 1: ["22:00", "09:00"], 2: ["", ""], 3: null }
    })
  );
  assert.equal(errors.length, 7);
  assert.ok(errors.some((error) => error.includes("Horário de Segunda")));
  assert.ok(errors.some((error) => error.includes("Horário de Terça")));
});

test("renderDataFile: current data.js is already in canonical form", async () => {
  const data = await loadData();
  assert.equal(renderDataFile(data), readFileSync(CURRENT_DATA, "utf8"));
});

test("applyPatch + renderDataFile round-trips through an importable module", async () => {
  const data = await loadData();
  const patch = normalizePatch(buildPatch(ISSUE_BODY));
  const next = {
    STORE: applyPatch(data.STORE, patch),
    GALLERY: data.GALLERY,
    WEEKDAYS: data.WEEKDAYS
  };
  const dir = mkdtempSync(path.join(tmpdir(), "dados-"));
  const file = path.join(dir, "data.mjs");
  try {
    writeFileSync(file, renderDataFile(next));
    const reloaded = await loadData(file);
    assert.equal(reloaded.STORE.phone, "+55 37 98888-7777");
    assert.equal(reloaded.STORE.instagram, data.STORE.instagram);
    assert.equal(reloaded.STORE.name, data.STORE.name);
    assert.deepEqual(reloaded.STORE.address, {
      street: "Rua das Flores, 10",
      district: "Centro",
      city: "Belo Horizonte",
      state: "MG",
      zip: "30100-000"
    });
    assert.deepEqual(reloaded.STORE.hours[1], ["09:00", "18:00"]);
    assert.equal(reloaded.STORE.hours[2], undefined);
    assert.deepEqual(reloaded.STORE.hours[0], data.STORE.hours[0]);
    assert.deepEqual(reloaded.GALLERY, data.GALLERY);
    assert.deepEqual(reloaded.WEEKDAYS, data.WEEKDAYS);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
