/**
 * The store apps' own screens: the home of a visitor without an account (app-guest-home.tsx) and the profile's legal
 * links (app-legal-links.tsx). Nothing here names a platform, a store, a price or the website: both apps read it.
 */
export const appHomeFr = {
  tagline: "Ton entraînement, guidé du début à la fin.",
  open_title: "À utiliser tout de suite, sans compte",
  cards: {
    builder: { title: "Séance sur mesure", text: "Choisis ton matériel et tes muscles : ta séance est prête en 3 étapes." },
    hiit: { title: "Minuteur HIIT et Tabata", text: "Règle l'effort, le repos et les tours, puis lance le chrono." },
    bag_rounds: { title: "Rounds au sac guidés", text: "Les enchaînements annoncés à la voix, round après round." },
    pilates: { title: "Pilates", text: "Les mouvements expliqués pas à pas, à faire sur un tapis." },
    combat: { title: "Sports de combat", text: "Boxe, boxe thaï, MMA, grappling : les techniques à connaître." },
    tools: { title: "Calculateurs", text: "IMC, calories, zones cardiaques et charge maximale." },
  },
  account_title: "Va plus loin avec ton compte",
  account_text: "Garde tes séances, suis des programmes et vois tes progrès semaine après semaine.",
  cta_signup: "Créer mon compte",
  cta_signin: "Me connecter",
  legal_title: "Informations légales",
  terms: "Conditions d'utilisation",
  privacy: "Confidentialité",
  sales: "Conditions de vente",
  about: "À propos",
  contact: "Nous écrire",
};

export type AppHomeTexts = typeof appHomeFr;
