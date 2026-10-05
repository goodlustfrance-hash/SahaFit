export const oneRepMaxFr = {
  meta_title: "Calculateur 1RM : estime ta charge maximale sur une répétition",
  meta_description:
    "Calcule ton 1RM (max sur une répétition) à partir d'une série : 7 formules (Epley, Brzycki…), tableau des pourcentages et charges pour la force, la masse et l'endurance.",
  meta_keywords:
    "calculateur 1RM, one rep max, charge maximale, max développé couché, max squat, formule Epley, formule Brzycki, pourcentage 1RM",
  page_title: "Calculateur 1RM",
  page_description:
    "Entre la charge soulevée et le nombre de répétitions : SahaFit estime ton max sur une répétition et te donne tes charges d'entraînement.",
  unit: "Unité",
  weight_label: "Charge soulevée",
  reps_label: "Répétitions réalisées",
  reps_hint: "Une série faite jusqu'à l'échec ou presque, idéalement entre 2 et 10 répétitions.",
  empty: "Entre une charge et un nombre de répétitions pour voir ton 1RM.",
  result_title: "Ton 1RM estimé",
  result_text: "Tu pourrais soulever environ {load} {unit} une seule fois.",
  rough: "Au-delà de 10 répétitions, l'estimation devient approximative.",
  formulas_title: "Détail par formule",
  table_title: "Tes charges d'entraînement",
  col_percent: "% du 1RM",
  col_load: "Charge",
  col_reps: "Répétitions",
  col_goal: "Objectif",
  reps_approx: "≈ {reps}",
  goals: {
    strength: "Force",
    hypertrophy: "Masse musculaire",
    endurance: "Endurance",
  },
  goal_help: {
    strength: "85–100 % du 1RM : 1 à 6 répétitions, 2 à 5 minutes de récupération.",
    hypertrophy: "67–85 % du 1RM : 6 à 12 répétitions, 1 à 2 minutes de récupération.",
    endurance: "Moins de 67 % du 1RM : 12 répétitions et plus, récupérations courtes.",
  },
  safety: "Ne teste pas ton vrai 1RM seul : échauffe-toi bien et fais-toi assister (pareur) sur les charges lourdes.",
  how_title: "Comment ça marche ?",
  how_text:
    "Plus tu fais de répétitions avec une charge, plus elle est loin de ton maximum. Les formules d'Epley, Brzycki, Lombardi, Mayhew, O'Conner, Wathan et Lander traduisent une série en 1RM ; SahaFit fait la moyenne des sept.",
} as const;
