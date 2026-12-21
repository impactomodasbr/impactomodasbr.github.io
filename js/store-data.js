export const DAY_FIELDS = [
  ["Segunda-feira", 1],
  ["Terça-feira", 2],
  ["Quarta-feira", 3],
  ["Quinta-feira", 4],
  ["Sexta-feira", 5],
  ["Sábado", 6],
  ["Domingo", 0]
];

export const DAY_LABELS = { 0: "Domingo", 1: "Segunda", 2: "Terça", 3: "Quarta", 4: "Quinta", 5: "Sexta", 6: "Sábado" };

const ADDRESS_LABELS = { street: "Rua", district: "Bairro", city: "Cidade", state: "UF", zip: "CEP" };

const isTime = (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value ?? ""));

export function normalizePatch(patch) {
  const next = structuredClone(patch);
  const address = next.address;
  if (address?.state) address.state = address.state.toUpperCase();
  if (address?.zip) address.zip = address.zip.replace(/^(\d{5})(\d{3})$/, "$1-$2");
  return next;
}

export function validatePatch(patch) {
  const errors = [];
  if (patch.phone !== undefined && patch.phone.replace(/\D/g, "").length < 10) {
    errors.push("WhatsApp: informe DDD + número (no mínimo 10 dígitos).");
  }
  if (patch.instagram !== undefined && !/^@?[\w.]+$/.test(patch.instagram)) {
    errors.push("Instagram: informe o @ do perfil, sem link.");
  }
  const address = patch.address ?? {};
  for (const [key, label] of Object.entries(ADDRESS_LABELS)) {
    if (address[key] !== undefined && !address[key].trim()) {
      errors.push(`${label}: preencha este campo.`);
    }
  }
  if (address.state && !/^[A-Z]{2}$/.test(address.state)) {
    errors.push("Estado: use a sigla com 2 letras (ex.: MG).");
  }
  if (address.zip && !/^\d{5}-\d{3}$/.test(address.zip)) {
    errors.push("CEP: use o formato 00000-000.");
  }
  for (const [day, range] of Object.entries(patch.hours ?? {})) {
    if (range === null) continue;
    const label = DAY_LABELS[day] ?? day;
    const valid = Array.isArray(range) && range.length === 2 && range.every(isTime);
    if (!valid) {
      errors.push(`Horário de ${label}: preencha abertura e fechamento, ou marque "Fechado".`);
    } else if (range[1] <= range[0]) {
      errors.push(`Horário de ${label}: o fechamento precisa ser depois da abertura.`);
    }
  }
  return errors;
}

export function applyPatch(store, patch) {
  const next = structuredClone(store);
  for (const [key, value] of Object.entries(patch)) {
    const isObject = value && typeof value === "object" && !Array.isArray(value);
    next[key] = isObject ? { ...next[key], ...value } : value;
  }
  return next;
}

const quote = (value) => JSON.stringify(String(value));

export function renderDataFile({ STORE, GALLERY, WEEKDAYS }) {
  const { street, district, city, state, zip } = STORE.address;
  const days = [0, 1, 2, 3, 4, 5, 6]
    .filter((day) => Array.isArray(STORE.hours[day]))
    .map((day) => `    ${day}: [${quote(STORE.hours[day][0])}, ${quote(STORE.hours[day][1])}]`)
    .join(",\n");
  const gallery = GALLERY.map(({ src, alt }) => `  { src: ${quote(src)}, alt: ${quote(alt)} }`).join(",\n");
  return `export const STORE = {
  name: ${quote(STORE.name)},
  category: ${quote(STORE.category)},
  phone: ${quote(STORE.phone)},
  instagram: ${quote(STORE.instagram)},
  address: {
    street: ${quote(street)},
    district: ${quote(district)},
    city: ${quote(city)},
    state: ${quote(state)},
    zip: ${quote(zip)}
  },
  hours: {
${days}
  }
};

export const GALLERY = [
${gallery}
];

export const WEEKDAYS = [${WEEKDAYS.map(quote).join(", ")}];`;
}
