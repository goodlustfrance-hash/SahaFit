/** "one_rep_max" namespace, English (defines the keys and their types): the one-rep max (1RM) calculator. */
export const oneRepMaxEn = {
  meta_title: "1RM Calculator: estimate your one-rep max",
  meta_description:
    "Calculate your 1RM (one-rep max) from a set: 7 formulas (Epley, Brzycki…), a percentage chart and loads for strength, muscle and endurance.",
  meta_keywords: "1RM calculator, one rep max, max lift, bench press max, squat max, Epley formula, Brzycki formula, 1RM percentage",
  page_title: "1RM Calculator",
  page_description:
    "Enter the load you lifted and the number of reps: SahaFit estimates your one-rep max and gives you your training loads.",
  unit: "Unit",
  weight_label: "Load lifted",
  reps_label: "Reps completed",
  reps_hint: "A set taken to failure or close to it, ideally between 2 and 10 reps.",
  empty: "Enter a load and a number of reps to see your 1RM.",
  result_title: "Your estimated 1RM",
  result_text: "You could lift about {load} {unit} once.",
  rough: "Above 10 reps, the estimate becomes rough.",
  formulas_title: "By formula",
  table_title: "Your training loads",
  col_percent: "% of 1RM",
  col_load: "Load",
  col_reps: "Reps",
  col_goal: "Goal",
  reps_approx: "≈ {reps}",
  goals: {
    strength: "Strength",
    hypertrophy: "Muscle mass",
    endurance: "Endurance",
  },
  goal_help: {
    strength: "85–100% of 1RM: 1 to 6 reps, 2 to 5 minutes of rest.",
    hypertrophy: "67–85% of 1RM: 6 to 12 reps, 1 to 2 minutes of rest.",
    endurance: "Under 67% of 1RM: 12 reps or more, short rests.",
  },
  safety: "Don't test your true 1RM alone: warm up well and use a spotter for heavy loads.",
  how_title: "How does it work?",
  how_text:
    "The more reps you can do with a load, the further it is from your maximum. The Epley, Brzycki, Lombardi, Mayhew, O'Conner, Wathan and Lander formulas turn a set into a 1RM; SahaFit averages all seven.",
} as const;
