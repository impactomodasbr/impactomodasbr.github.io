import { STORE, WEEKDAYS, GALLERY } from "./data.js";

export function mapsUrl(query) {
  return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(query);
}

export function whatsappLink(phone, text) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length < 10) return null;
  // National number (DDD + number, 10-11 digits): add country code 55; international already has it.
  const full = digits.length <= 11 ? "55" + digits : digits;
  return "https://wa.me/" + full + "?text=" + encodeURIComponent(text);
}

export function instagramUrl(instagram) {
  const user = String(instagram || "").trim().replace(/^@/, "");
  return /^[\w.]+$/.test(user) ? "https://www.instagram.com/" + user : null;
}

function toMinutes(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

// Sao Paulo timezone: hours on the page refer to the store, not the visitor.
function saoPauloNow() {
  return new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
}

// "open" | "closed" | "before" | "after" | null (day has no hours)
export function openState(hours, now) {
  const range = hours[now.getDay()];
  if (!range || range.length !== 2) return null;
  const [opens, closes] = range.map(toMinutes);
  if (Number.isNaN(opens) || Number.isNaN(closes) || closes <= opens) return null;
  const t = now.getHours() * 60 + now.getMinutes();
  if (t < opens) return "before";
  if (t < closes) return "open";
  return "after";
}

export function stateMessage(state, range) {
  if (state === "open") return "Aberta agora";
  if (state === "before") return `Abre hoje às ${range[0]}`;
  if (state === "closed" || state === "after") return "Fechada agora";
  return null;
}

export function formatRange(range) {
  return range && range.length === 2 ? `${range[0]} às ${range[1]}` : "Não informado";
}

export function mapsEmbedUrl(query) {
  const trimmed = String(query || "").trim();
  if (!trimmed) return "";
  return "https://maps.google.com/maps?q=" + encodeURIComponent(trimmed) + "&output=embed";
}

export function buildHoursTable(hours) {
  return WEEKDAYS.map((day, i) =>
    `<tr><th>${day}</th><td>${formatRange(hours[(i + 1) % 7])}</td></tr>`
  ).join("");
}

export function galleryHtml(items) {
  return items
    .map(({ src, alt }) => `<img src="${src}" alt="${alt}" loading="lazy" decoding="async">`)
    .join("");
}

function updateStatus() {
  const now = saoPauloNow();
  const range = STORE.hours[now.getDay()];
  const state = openState(STORE.hours, now);
  const message = stateMessage(state, range);
  const statusEl = document.getElementById("storeStatus");
  statusEl.textContent = message || "Consulte os horários pelo Google Maps.";
}

// Exported so tests can call it after time advances.
export function refresh() {
  updateStatus();
}

// Keep the status correct while the tab stays open (it may sit open all day).
function start() {
  const { phone } = STORE;

  document.getElementById("routeBtn").href = mapsUrl(addressQuery(STORE.address));
  document.getElementById("storeCategory").textContent = STORE.category.toLocaleUpperCase("pt-BR");
  const embedUrl = mapsEmbedUrl(addressQuery(STORE.address));
  if (embedUrl) {
    document.getElementById("mapsEmbed").src = embedUrl;
  } else {
    document.getElementById("mapsEmbed").remove();
    document.getElementById("mapsNote").remove();
  }
  document.getElementById("hoursTable").innerHTML = buildHoursTable(STORE.hours);
  document.getElementById("hoursNotice").textContent =
    "Horários de funcionamento da loja.";

  const { street, district, city, state, zip } = STORE.address;
  document.getElementById("addressCard").textContent =
    `${street} — ${district}\n${city} — ${state}, ${zip}`;
  document.getElementById("footerAddress").textContent =
    `${STORE.name} — ${street}, ${district}, ${city} - ${state}.`;

  updateStatus();

  const wa = whatsappLink(phone, `Olá! Vim pelo site da ${STORE.name} e quero saber mais.`);
  const ig = instagramUrl(STORE.instagram);
  const contactLines = [];
  if (wa) {
    const btn = document.getElementById("whatsBtn");
    btn.href = wa;
    btn.hidden = false;
    contactLines.push(`WhatsApp: <a href="${wa}">${phone}</a>`);
  }
  if (ig) {
    contactLines.push(`Instagram: <a href="${ig}">${STORE.instagram}</a>`);
  }
  if (contactLines.length) {
    document.getElementById("contactInfo").innerHTML = contactLines.join("<br>");
  }

  document.getElementById("galleryGrid").innerHTML = galleryHtml(GALLERY);
  if (ig) {
    const galleryBtn = document.getElementById("galleryInstagram");
    galleryBtn.href = ig;
    galleryBtn.hidden = false;
  }

  document.getElementById("highlights").innerHTML = [
    [STORE.category, "Peças para o dia a dia, trabalho e ocasiões especiais."],
    ["No centro da cidade", "Fácil de encontrar, na Rua Benedito Valadares, 324."],
    ["Atendimento próximo", "Conte com ajuda para escolher o que combina com você."]
  ].map(([title, desc]) => `<div class="card"><h3>${title}</h3><p>${desc}</p></div>`).join("");

  // Refresh status every minute and when the tab becomes visible again.
  setInterval(updateStatus, 60 * 1000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) updateStatus();
  });
}

export function addressQuery(address) {
  // Single source of truth for the address: drives both the displayed copy
  // and the Maps destination so they can never drift apart.
  return `${address.street}, ${address.district}, ${address.city} - ${address.state}, ${address.zip} Brasil`;
}

if (typeof document !== "undefined" && document.getElementById("hoursTable")) start();