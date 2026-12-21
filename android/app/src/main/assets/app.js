import { DAY_FIELDS, applyPatch, normalizePatch, renderDataFile, validatePatch } from "./store-data.js";

const OWNER = "impactomodasbr";
const REPO = "impactomodasbr.github.io";
const BRANCH = "main";
const CONTENTS_PATH = `/repos/${OWNER}/${REPO}/contents/js/data.js`;

const bridge = window.Android;
const $ = (id) => document.getElementById(id);
const views = { setup: $("setup"), login: $("login"), editor: $("editor") };
const form = $("dataForm");
const errorsEl = $("errors");
const statusEl = $("status");
const loginMsg = $("loginMsg");
const loginStart = $("loginStart");
const deviceBox = $("deviceBox");
const deviceCodeEl = $("deviceCode");
const deviceStatusEl = $("deviceStatus");
const loginBtn = $("loginBtn");
const saveBtn = $("saveBtn");
const retryBtn = $("retryBtn");
const whoami = $("whoami");

let token = bridge ? bridge.getToken() : "";
let sha = null;
let base = null;
let verificationUri = "https://github.com/login/device";
let requestCounter = 0;
const pending = new Map();

function show(name) {
  for (const [key, view] of Object.entries(views)) view.hidden = key !== name;
}

function bytesToBase64(bytes) {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode.apply(null, bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

function textToBase64(text) {
  return bytesToBase64(new TextEncoder().encode(text));
}

function base64ToText(base64) {
  const binary = atob(base64.replace(/\s/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new TextDecoder().decode(bytes);
}

function parseDataFile(source) {
  const code = source.replace(/^export\s+/gm, "") + "\nreturn { STORE, GALLERY, WEEKDAYS };";
  return new Function(code)();
}

window.__nativeResponse = (id, payload) => {
  const entry = pending.get(id);
  if (!entry) return;
  pending.delete(id);
  let response;
  try {
    response = JSON.parse(payload);
  } catch {
    entry.reject(new Error("resposta inválida"));
    return;
  }
  if (response.error) {
    entry.reject(new Error(response.error));
    return;
  }
  entry.resolve(response);
};

function nativeHttp(method, url, headers, bodyText) {
  return new Promise((resolve, reject) => {
    requestCounter += 1;
    const id = `req-${requestCounter}`;
    pending.set(id, { resolve, reject });
    bridge.http(id, method, url, JSON.stringify(headers ?? {}), bodyText == null ? "" : textToBase64(bodyText));
  });
}

async function github(path, { method = "GET", body } = {}) {
  const headers = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28"
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers["Content-Type"] = "application/json";
  const response = await nativeHttp(
    method,
    `https://api.github.com${path}`,
    headers,
    body ? JSON.stringify(body) : null
  );
  const text = response.body ? base64ToText(response.body) : "";
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  return { ok: response.status >= 200 && response.status < 300, status: response.status, data };
}

function buildHours() {
  const fieldset = document.createElement("fieldset");
  fieldset.innerHTML = "<legend>Horários de atendimento</legend>";
  for (const [label, day] of DAY_FIELDS) {
    const row = document.createElement("div");
    row.className = "day";
    row.innerHTML = `
      <span class="day-name">${label}</span>
      <input type="time" name="open-${day}" aria-label="Abertura ${label}">
      <span class="day-sep">às</span>
      <input type="time" name="close-${day}" aria-label="Fechamento ${label}">
      <label class="closed"><input type="checkbox" name="closed-${day}"> Fechado</label>`;
    fieldset.append(row);
  }
  fieldset.addEventListener("change", (event) => {
    const name = event.target.name ?? "";
    if (!name.startsWith("closed-")) return;
    const day = name.slice("closed-".length);
    form.elements[`open-${day}`].disabled = event.target.checked;
    form.elements[`close-${day}`].disabled = event.target.checked;
  });
  $("hours").append(fieldset);
}

function fillForm(store) {
  const address = store.address;
  form.elements.phone.value = store.phone;
  form.elements.instagram.value = store.instagram;
  form.elements.street.value = address.street;
  form.elements.district.value = address.district;
  form.elements.city.value = address.city;
  form.elements.state.value = address.state;
  form.elements.zip.value = address.zip;
  for (const [, day] of DAY_FIELDS) {
    const range = store.hours[day];
    const closed = !Array.isArray(range);
    form.elements[`closed-${day}`].checked = closed;
    form.elements[`open-${day}`].disabled = closed;
    form.elements[`close-${day}`].disabled = closed;
    form.elements[`open-${day}`].value = closed ? "" : range[0];
    form.elements[`close-${day}`].value = closed ? "" : range[1];
  }
  errorsEl.hidden = true;
  errorsEl.replaceChildren();
}

function readForm() {
  const hours = {};
  for (const [, day] of DAY_FIELDS) {
    hours[day] = form.elements[`closed-${day}`].checked
      ? null
      : [form.elements[`open-${day}`].value, form.elements[`close-${day}`].value];
  }
  return normalizePatch({
    phone: form.elements.phone.value.trim(),
    instagram: form.elements.instagram.value.trim(),
    address: {
      street: form.elements.street.value.trim(),
      district: form.elements.district.value.trim(),
      city: form.elements.city.value.trim(),
      state: form.elements.state.value.trim().toUpperCase(),
      zip: form.elements.zip.value.trim()
    },
    hours
  });
}

function resetLoginView() {
  loginStart.hidden = false;
  deviceBox.hidden = true;
  loginBtn.disabled = false;
}

function signOut(message = "") {
  token = "";
  sha = null;
  base = null;
  if (bridge) bridge.clearToken();
  form.reset();
  errorsEl.hidden = true;
  errorsEl.replaceChildren();
  retryBtn.hidden = true;
  saveBtn.disabled = false;
  whoami.textContent = "";
  resetLoginView();
  deviceCodeEl.textContent = "";
  show("login");
  loginMsg.textContent = message;
}

async function loadData() {
  const file = await github(`${CONTENTS_PATH}?ref=${encodeURIComponent(BRANCH)}`);
  if (!file.ok) throw Object.assign(new Error(`contents ${file.status}`), { status: file.status });
  if (!file.data || typeof file.data.content !== "string") throw new Error("conteúdo inválido");
  const module = parseDataFile(base64ToText(file.data.content));
  base = { STORE: module.STORE, GALLERY: module.GALLERY, WEEKDAYS: module.WEEKDAYS };
  sha = file.data.sha;
  fillForm(base.STORE);
}

async function start() {
  show("editor");
  retryBtn.hidden = true;
  statusEl.textContent = "Carregando...";
  saveBtn.disabled = true;
  try {
    const user = await github("/user");
    if (user.status === 401) return signOut("Sua sessão expirou. Entre novamente.");
    if (!user.ok || !user.data?.login) {
      statusEl.textContent = "Não consegui falar com o GitHub. Tente de novo.";
      retryBtn.hidden = false;
      return;
    }
    const repo = await github(`/repos/${OWNER}/${REPO}`);
    if (repo.status === 401) return signOut("Sua sessão expirou. Entre novamente.");
    if (!repo.ok) {
      statusEl.textContent = "Não consegui acessar o repositório do site.";
      retryBtn.hidden = false;
      return;
    }
    if (!repo.data?.permissions?.push) {
      return signOut(`A conta @${user.data.login} não tem permissão para editar os dados da loja.`);
    }
    whoami.textContent = `Conectado como @${user.data.login}`;
    await loadData();
    statusEl.textContent = "";
    saveBtn.disabled = false;
  } catch (error) {
    if (error.status === 401) return signOut("Sua sessão expirou. Entre novamente.");
    statusEl.textContent = "Não consegui carregar os dados do site. Confira a internet e tente de novo.";
    retryBtn.hidden = false;
  }
}

function startLogin() {
  loginMsg.textContent = "Gerando código...";
  loginBtn.disabled = true;
  deviceBox.hidden = true;
  bridge.startLogin();
}

window.onDeviceCode = (payload) => {
  let data;
  try {
    data = JSON.parse(payload);
  } catch {
    window.onDeviceError("Não consegui iniciar o login com o GitHub.");
    return;
  }
  verificationUri = data.verification_uri || "https://github.com/login/device";
  deviceCodeEl.textContent = data.user_code;
  deviceStatusEl.textContent = "Aguardando autorização no GitHub...";
  loginMsg.textContent = "";
  loginStart.hidden = true;
  deviceBox.hidden = false;
};

window.onDeviceToken = () => {
  token = bridge.getToken();
  show("editor");
  start();
};

window.onDeviceError = (message) => {
  resetLoginView();
  loginMsg.textContent = message || "Não foi possível entrar com o GitHub.";
};

async function save(event) {
  event.preventDefault();
  if (!base) return;
  errorsEl.hidden = true;
  errorsEl.replaceChildren();
  statusEl.textContent = "";
  const patch = readForm();
  const errors = validatePatch(patch);
  if (errors.length) {
    for (const error of errors) {
      const item = document.createElement("li");
      item.textContent = error;
      errorsEl.append(item);
    }
    errorsEl.hidden = false;
    return;
  }
  const nextStore = applyPatch(base.STORE, patch);
  const text = renderDataFile({ STORE: nextStore, GALLERY: base.GALLERY, WEEKDAYS: base.WEEKDAYS });
  saveBtn.disabled = true;
  statusEl.textContent = "Salvando...";
  try {
    const response = await github(CONTENTS_PATH, {
      method: "PUT",
      body: {
        message: "Atualizar dados da loja pelo aplicativo",
        content: textToBase64(text),
        sha,
        branch: BRANCH
      }
    });
    if (response.status === 401) return signOut("Sua sessão expirou. Entre novamente.");
    if (response.status === 409 || response.status === 422) {
      await loadData();
      statusEl.textContent = "Outra pessoa salvou uma alteração enquanto você editava. Recarreguei os dados; confira e salve de novo.";
      return;
    }
    if (!response.ok) {
      statusEl.textContent = response.status === 403 || response.status === 404
        ? "Não foi possível salvar: sua conta precisa de permissão de escrita neste repositório."
        : `Não foi possível salvar agora (erro ${response.status}). Tente de novo.`;
      return;
    }
    if (!response.data?.content?.sha) {
      statusEl.textContent = "Não foi possível confirmar o salvamento. Recarregue os dados e confira.";
      return;
    }
    base = { STORE: nextStore, GALLERY: base.GALLERY, WEEKDAYS: base.WEEKDAYS };
    sha = response.data.content.sha;
    fillForm(base.STORE);
    statusEl.textContent = "Dados salvos! O site atualiza em até 1 minuto.";
  } catch {
    statusEl.textContent = "Sem conexão com o GitHub. Confira a internet e tente de novo.";
  } finally {
    saveBtn.disabled = false;
  }
}

function cancelLogin() {
  bridge.cancelLogin();
  resetLoginView();
  loginMsg.textContent = "Login cancelado.";
}

buildHours();
loginBtn.addEventListener("click", startLogin);
$("openGithubBtn").addEventListener("click", () => bridge.openUrl(verificationUri));
$("copyCodeBtn").addEventListener("click", () => bridge.copyText(deviceCodeEl.textContent));
$("cancelLoginBtn").addEventListener("click", cancelLogin);
$("logoutBtn").addEventListener("click", () => signOut());
retryBtn.addEventListener("click", () => start());
form.addEventListener("submit", save);

if (!bridge) {
  show("setup");
} else if (!bridge.getClientId()) {
  show("setup");
} else if (token) {
  start();
} else {
  show("login");
}
