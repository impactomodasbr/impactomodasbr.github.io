import { appendFileSync, copyFileSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  DAY_FIELDS,
  DAY_LABELS,
  applyPatch,
  normalizePatch,
  renderDataFile,
  validatePatch
} from "../js/store-data.js";

const DATA_URL = new URL("../js/data.js", import.meta.url);

const TEXT_FIELDS = [
  ["WhatsApp / telefone", ["phone"]],
  ["Instagram", ["instagram"]],
  ["Rua", ["address", "street"]],
  ["Bairro", ["address", "district"]],
  ["Cidade", ["address", "city"]],
  ["Estado (UF)", ["address", "state"]],
  ["CEP", ["address", "zip"]]
];

export const FORM_LABELS = [...TEXT_FIELDS.map(([label]) => label), ...DAY_FIELDS.map(([label]) => label)];

const ADDRESS_LABELS = { street: "Rua", district: "Bairro", city: "Cidade", state: "UF", zip: "CEP" };

export function parseSections(body) {
  const sections = new Map();
  for (const chunk of String(body ?? "").split(/^### /m).slice(1)) {
    const [label, ...lines] = chunk.split("\n");
    const value = lines.join("\n").trim();
    sections.set(label.trim(), value === "_No response_" ? "" : value);
  }
  return sections;
}

function setPath(target, keys, value) {
  const last = keys.at(-1);
  let node = target;
  for (const key of keys.slice(0, -1)) {
    node[key] ??= {};
    node = node[key];
  }
  node[last] = value;
}

function parseHours(label, value) {
  if (value.toLowerCase() === "fechado") return null;
  const match = value.match(/^(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})$/);
  if (!match) {
    throw new Error(`${label}: escreva o horário como 09:00-22:00, ou "fechado" para dia sem atendimento.`);
  }
  const [, openHour, openMinute, closeHour, closeMinute] = match;
  const valid =
    Number(openHour) <= 23 &&
    Number(closeHour) <= 23 &&
    Number(openMinute) <= 59 &&
    Number(closeMinute) <= 59;
  if (!valid || Number(closeHour) * 60 + Number(closeMinute) <= Number(openHour) * 60 + Number(openMinute)) {
    throw new Error(`${label}: horário inválido em "${value}" (a abertura precisa ser antes do fechamento).`);
  }
  const pad = (hour) => String(hour).padStart(2, "0");
  return [`${pad(openHour)}:${openMinute}`, `${pad(closeHour)}:${closeMinute}`];
}

export function buildPatch(body) {
  const sections = parseSections(body);
  const patch = {};
  for (const [label, keys] of TEXT_FIELDS) {
    const value = sections.get(label);
    if (value) setPath(patch, keys, value);
  }
  for (const [label, day] of DAY_FIELDS) {
    const value = sections.get(label);
    if (!value) continue;
    (patch.hours ??= {})[day] = parseHours(label, value);
  }
  return patch;
}

export async function loadData(file = DATA_URL) {
  const copy = path.join(tmpdir(), `impacto-data-${randomUUID()}.mjs`);
  copyFileSync(file, copy);
  try {
    return await import(pathToFileURL(copy).href);
  } finally {
    rmSync(copy, { force: true });
  }
}

function output(name, value) {
  if (!process.env.GITHUB_OUTPUT) return;
  const marker = `__${name}_${randomUUID()}__`;
  appendFileSync(process.env.GITHUB_OUTPUT, `${name}<<${marker}\n${value}\n${marker}\n`);
}

function summarize(patch) {
  const lines = [];
  if (patch.phone) lines.push(`- WhatsApp: ${patch.phone}`);
  if (patch.instagram) lines.push(`- Instagram: ${patch.instagram}`);
  for (const [key, label] of Object.entries(ADDRESS_LABELS)) {
    if (patch.address?.[key]) lines.push(`- ${label}: ${patch.address[key]}`);
  }
  for (const [day, range] of Object.entries(patch.hours ?? {})) {
    lines.push(`- ${DAY_LABELS[day]}: ${range ? `${range[0]} às ${range[1]}` : "fechado"}`);
  }
  return lines.join("\n");
}

async function main() {
  let patch;
  try {
    patch = normalizePatch(buildPatch(process.env.ISSUE_BODY));
  } catch (error) {
    output("status", "invalid");
    output("message", `❌ Não consegui aplicar os dados:\n\n${error.message}`);
    return;
  }

  const errors = validatePatch(patch);
  if (errors.length) {
    output("status", "invalid");
    output("message", `❌ Não consegui aplicar os dados:\n\n${errors.map((error) => `- ${error}`).join("\n")}`);
    return;
  }

  if (Object.keys(patch).length === 0) {
    output("status", "unchanged");
    output("message", "ℹ️ Nenhum campo foi preenchido, então o site ficou como está.");
    return;
  }

  const data = await loadData();
  const next = {
    STORE: applyPatch(data.STORE, patch),
    GALLERY: data.GALLERY,
    WEEKDAYS: data.WEEKDAYS
  };
  const text = renderDataFile(next);
  if (text === readFileSync(DATA_URL, "utf8")) {
    output("status", "unchanged");
    output("message", "ℹ️ Os dados enviados já estão no site. Nada mudou.");
    return;
  }

  writeFileSync(DATA_URL, text);
  output("status", "applied");
  output("message", `✅ Dados atualizados no site:\n\n${summarize(patch)}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
