/**
 * The SahaFit modules the AI coach can open for the member (deep links). The model only ever names a module id; the
 * link is built here, so it can never send someone to an address outside the app.
 */
export const AI_MODULES = {
  fridge: { path: "/tools/chef-ia", description: "Chef IA (AI Chef): photo or list of the ingredients → dishes and menus with calories; photo of a ready plate → its calories and macros" },
  combat: { path: "/combat", description: "Combat: boxing, Muay Thai, MMA and grappling workouts and technique" },
  bag_rounds: { path: "/tools/bag-rounds", description: "Guided heavy-bag rounds with voice-called combinations" },
  pilates: { path: "/pilates", description: "Pilates: mat moves with pictures, instructions and demo videos, and beginner to advanced Pilates programs" },
  programs: { path: "/programs", description: "Programmes: guided weeks of fitness, combat and Pilates, session after session" },
  program_generator: { path: "/programs/generate", description: "Create a personalised program" },
  workout_builder: { path: "/seance", description: "Séance sur mesure: workout generated in 3 steps (equipment, muscles, exercises)" },
  pilates_workout: {
    path: "/seance?discipline=pilates",
    description: "Séance Pilates sur mesure: a mat Pilates workout to do now, built in 3 steps (level, zones to work, moves)",
  },
  hiit: { path: "/hiit", description: "HIIT & Tabata: voice-guided intervals with a demo of each move" },
  videos: { path: "/hiit/videos", description: "Séances vidéo: follow-along cardio videos with a coach (HIIT, Tabata, no-jump cardio)" },
  running: { path: "/running", description: "Course: GPS running with pace, goals and history" },
  running_history: { path: "/running/history", description: "History of the member's runs" },
  progress: { path: "/statistics", description: "Mes progrès: statistics, regularity and records" },
  tools: { path: "/tools", description: "Outils: every calculator" },
  calorie_calculator: { path: "/tools/calorie-calculator", description: "Daily calorie needs calculator" },
  bmi_calculator: { path: "/tools/bmi-calculator", description: "BMI calculator" },
  heart_rate_zones: { path: "/tools/heart-rate-zones", description: "Heart-rate zones and pulse measurement with the phone camera" },
  one_rep_max: { path: "/tools/one-rep-max", description: "One-rep max (1RM) calculator with a load table" },
  profile: { path: "/profile", description: "Profile: age, height, weight, goals, level, disciplines" },
} as const;

export type AiModuleId = keyof typeof AI_MODULES;

export const AI_MODULE_IDS = Object.keys(AI_MODULES) as [AiModuleId, ...AiModuleId[]];

export function isAiModuleId(value: unknown): value is AiModuleId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(AI_MODULES, value);
}

export function aiModuleHref(module: AiModuleId, locale: string): string {
  return `/${locale}${AI_MODULES[module].path}`;
}

/** A module button attached to an answer, as stored with the message and sent to the chat. */
export interface AiModuleLink {
  module: AiModuleId;
  href: string;
  label: string;
}

/** Keeps the label short and plain: it is shown on a button. */
export function moduleLink(module: AiModuleId, label: string, locale: string): AiModuleLink {
  const clean = label.replace(/\s+/g, " ").trim().slice(0, 60);
  return { module, href: aiModuleHref(module, locale), label: clean || module };
}

/** Reads the links stored with a message (JSON column), dropping anything that is not a known module. */
export function parseModuleLinks(raw: unknown, locale: string): AiModuleLink[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const { module, label } = item as { module?: unknown; label?: unknown };
    return isAiModuleId(module) ? [moduleLink(module, typeof label === "string" ? label : "", locale)] : [];
  });
}
