// Central store data: change address, phone and hours here.
// Hours not confirmed by the owner yet: Mon-Fri 09:00-18:00 is an estimate,
// Sat/Sun stay null until confirmed.
export const STORE = {
  name: "Impacto Modas",
  phone: "",
  instagram: "",
  address: {
    street: "Rua Benedito Valadares, 324",
    district: "Centro",
    city: "Pará de Minas",
    state: "MG",
    zip: "35660-630"
  },
  hours: {
    0: null,
    1: ["09:00", "18:00"],
    2: ["09:00", "18:00"],
    3: ["09:00", "18:00"],
    4: ["09:00", "18:00"],
    5: ["09:00", "18:00"],
    6: null
  }
};

export const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];