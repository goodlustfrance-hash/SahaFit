import { GENERATOR_DISCIPLINES } from "@/features/program-generator/model/build-program-plan";

/**
 * Categories an admin can give a program: the disciplines the catalogue groups by (/programs shows one heading per
 * discipline, in this order of keys). A free text would land under "Other programs". Admin pages are in French.
 */
const LABELS: Record<(typeof GENERATOR_DISCIPLINES)[number], string> = {
  fitness: "Fitness",
  pilates: "Pilates",
  boxing: "Boxe",
  muay_thai: "Boxe thaï",
  mma: "MMA",
  grappling: "Grappling",
};

export const PROGRAM_CATEGORIES = GENERATOR_DISCIPLINES.map((value) => ({ value, label: LABELS[value] }));

/** The label of a stored category; an older free-text category is shown as it was typed. */
export const programCategoryLabel = (category: string): string =>
  PROGRAM_CATEGORIES.find((option) => option.value === category)?.label ?? category;
