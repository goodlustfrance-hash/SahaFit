/** Texts of the site's own pages: legal pages, about, sign-in, password reset. */
export const sitePagesFr = {
  terms: {
    title: "Conditions générales d'utilisation",
    subtitle: "Merci de lire attentivement ces conditions avant d'utiliser nos services.",
    meta_description: "Les conditions générales d'utilisation de SahaFit, le site et les applications.",
  },
  privacy: {
    title: "Politique de confidentialité",
    subtitle: "Voici comment nous traitons tes données personnelles.",
    meta_description: "Comment SahaFit collecte, utilise et protège tes données personnelles.",
  },
  sales: {
    meta_description: "Les conditions générales de vente des abonnements et des crédits IA SahaFit.",
  },
  about: {
    title: "À propos de SahaFit",
    description: "SahaFit, l'application de fitness, de sports de combat et de Pilates : séances, programmes, coach IA et outils.",
  },
  signin: {
    title: "Connexion",
    description: "Connecte-toi à ton compte SahaFit.",
  },
  reset: {
    title: "Réinitialisation du mot de passe",
    subtitle: "Choisis un nouveau mot de passe",
    invalid_link: "Le lien de réinitialisation est invalide ou a expiré. Demande un nouveau lien.",
    new_password: "Nouveau mot de passe",
    confirm_password: "Confirmer le mot de passe",
    submit: "Réinitialiser le mot de passe",
    submitting: "Réinitialisation en cours…",
    mismatch: "Les mots de passe ne correspondent pas",
  },
  password: {
    placeholder: "Mot de passe",
    label: "Solidité du mot de passe",
    requirements: "Conditions du mot de passe",
    enter: "Saisis un mot de passe",
    weak: "Mot de passe faible",
    medium: "Mot de passe moyen",
    strong: "Mot de passe solide",
    must_contain: "Il doit contenir :",
    min_length: "Au moins 8 caractères",
    number: "Au moins 1 chiffre",
    lowercase: "Au moins 1 minuscule",
    uppercase: "Au moins 1 majuscule",
    met: " – condition remplie",
    not_met: " – condition non remplie",
  },
  invalid_email: "Adresse e-mail invalide",
} as const;
