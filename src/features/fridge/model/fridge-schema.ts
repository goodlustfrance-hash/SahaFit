/**
 * "What's in my fridge": the user photographs a fridge (or types what is in it), SahaFit lists the ingredients, then
 * proposes dishes and a one-day menu with calories and macros per serving. The model answers are estimates from typical
 * nutritional values, never measured: the UI says so.
 *
 * Two shapes live here:
 * - the request bodies of POST /api/nutrition/fridge (checked with the app's zod, like every API route);
 * - the answers asked from Claude (structured outputs, zod/v4 as the SDK helper requires). The answer schemas carry no
 *   numeric bounds and no enums: the SDK helper only turns an enum into a description, so a model writing "légume"
 *   instead of "vegetable" would make the whole answer fail validation. Codes are plain strings described in the
 *   schema; normalizeMealPlan() and normalizeDetection() map unknown codes to a default and bound the numbers.
 */
import * as z4 from "zod/v4";
import { z } from "zod";

// ---------------------------------------------------------------------------------------------------------------
// Request bodies
// ---------------------------------------------------------------------------------------------------------------

export const FRIDGE_LOCALES = ["fr", "en", "es", "pt", "ru", "zh-CN", "ar"] as const;
export type FridgeLocale = (typeof FRIDGE_LOCALES)[number];

export const FRIDGE_GOALS = ["lose", "maintain", "gain"] as const;
export type FridgeGoal = (typeof FRIDGE_GOALS)[number];

export const FRIDGE_DIETS = ["none", "vegetarian", "vegan", "halal", "no_pork", "gluten_free", "lactose_free"] as const;
export type FridgeDiet = (typeof FRIDGE_DIETS)[number];

export const FRIDGE_LIMITS = {
  maxImages: 3,
  /** Base64 length of one photo (about 2.2 MB of JPEG): the browser resizes them well under it. */
  maxImageBase64: 3_000_000,
  maxIngredients: 40,
  maxIngredientLength: 80,
  minCalories: 1200,
  maxCalories: 4500,
  maxServings: 6,
} as const;

const localeSchema = z.enum(FRIDGE_LOCALES);

export const detectRequestSchema = z.object({
  mode: z.literal("detect"),
  locale: localeSchema,
  images: z
    .array(
      z.object({
        mediaType: z.enum(["image/jpeg", "image/png", "image/webp"]),
        // Plain base64, no data: prefix
        data: z.string().min(100).max(FRIDGE_LIMITS.maxImageBase64).regex(/^[A-Za-z0-9+/]+={0,2}$/),
      }),
    )
    .min(1)
    .max(FRIDGE_LIMITS.maxImages),
});

export const cookRequestSchema = z.object({
  mode: z.literal("cook"),
  locale: localeSchema,
  ingredients: z.array(z.string().trim().min(1).max(FRIDGE_LIMITS.maxIngredientLength)).min(1).max(FRIDGE_LIMITS.maxIngredients),
  goal: z.enum(FRIDGE_GOALS),
  diet: z.enum(FRIDGE_DIETS),
  servings: z.number().int().min(1).max(FRIDGE_LIMITS.maxServings),
  /** Daily calorie target of the menu; null lets the goal decide. */
  calorieTarget: z.number().int().min(FRIDGE_LIMITS.minCalories).max(FRIDGE_LIMITS.maxCalories).nullable(),
});

export const fridgeRequestSchema = z.discriminatedUnion("mode", [detectRequestSchema, cookRequestSchema]);
export type DetectRequest = z.infer<typeof detectRequestSchema>;
export type CookRequest = z.infer<typeof cookRequestSchema>;

// ---------------------------------------------------------------------------------------------------------------
// Answers asked from Claude
// ---------------------------------------------------------------------------------------------------------------

export const INGREDIENT_CATEGORIES = ["vegetable", "fruit", "meat", "fish", "egg_dairy", "grain", "legume", "condiment", "drink", "other"] as const;
export type IngredientCategory = (typeof INGREDIENT_CATEGORIES)[number];

export const detectionAnswerSchema = z4.object({
  ingredients: z4.array(
    z4.object({
      name: z4.string(),
      quantity: z4.string(),
      category: z4.string().describe(`One of these English codes, exactly: ${INGREDIENT_CATEGORIES.join(", ")}`),
    }),
  ),
  /** Short remark for the user (e.g. "the bottom shelf is too dark to read"); empty when there is nothing to say. */
  note: z4.string(),
});
export type DetectionAnswer = z4.infer<typeof detectionAnswerSchema>;

export const MEAL_TYPES = ["breakfast", "lunch", "dinner", "snack"] as const;
export type MealType = (typeof MEAL_TYPES)[number];

const MEAL_TYPE_CODES = `One of these English codes, exactly: ${MEAL_TYPES.join(", ")}`;

const nutrition = {
  calories: z4.number(),
  proteinG: z4.number(),
  carbsG: z4.number(),
  fatG: z4.number(),
};

export const mealPlanAnswerSchema = z4.object({
  dishes: z4.array(
    z4.object({
      name: z4.string(),
      description: z4.string(),
      mealType: z4.string().describe(MEAL_TYPE_CODES),
      prepMinutes: z4.number(),
      difficulty: z4.string().describe("One of these English codes, exactly: easy, medium, hard"),
      servings: z4.number(),
      /** Per serving. */
      ...nutrition,
      ingredients: z4.array(z4.object({ name: z4.string(), quantity: z4.string(), fromFridge: z4.boolean() })),
      steps: z4.array(z4.string()),
    }),
  ),
  dayMenu: z4.object({
    meals: z4.array(z4.object({ mealType: z4.string().describe(MEAL_TYPE_CODES), dish: z4.string(), ...nutrition })),
    /** One sentence on how the day fits the goal. */
    summary: z4.string(),
  }),
  shoppingTips: z4.array(z4.string()),
});
export type MealPlanAnswer = z4.infer<typeof mealPlanAnswerSchema>;

// ---------------------------------------------------------------------------------------------------------------
// Cleaned results sent to the browser
// ---------------------------------------------------------------------------------------------------------------

export interface Nutrition {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface DetectedIngredient {
  name: string;
  quantity: string;
  category: IngredientCategory;
}

export interface Detection {
  ingredients: DetectedIngredient[];
  note: string;
}

export interface Dish extends Nutrition {
  name: string;
  description: string;
  mealType: MealType;
  prepMinutes: number;
  difficulty: "easy" | "medium" | "hard";
  servings: number;
  ingredients: Array<{ name: string; quantity: string; fromFridge: boolean }>;
  steps: string[];
}

export interface MealPlan {
  dishes: Dish[];
  dayMenu: { meals: Array<Nutrition & { mealType: MealType; dish: string }>; total: Nutrition; summary: string };
  shoppingTips: string[];
}

const MAX_TEXT = 400;
const MAX_NAME = 120;

const text = (value: unknown, max = MAX_TEXT) => (typeof value === "string" ? value.trim().slice(0, max) : "");

/** A whole number in [min, max], or null when the value is not a finite number. */
function bounded(value: unknown, min: number, max: number): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.round(Math.min(max, Math.max(min, value)));
}

/**
 * Calories of a serving, kept coherent with its macros: 4 kcal per gram of protein and carbohydrate, 9 per gram of fat.
 * The model's figure is kept when it is within 20 % of the macros' total, else the macros' total wins.
 */
export function coherentNutrition(raw: Partial<Record<keyof Nutrition, unknown>>): Nutrition | null {
  const proteinG = bounded(raw.proteinG, 0, 300);
  const carbsG = bounded(raw.carbsG, 0, 600);
  const fatG = bounded(raw.fatG, 0, 300);
  if (proteinG === null || carbsG === null || fatG === null) return null;
  const fromMacros = proteinG * 4 + carbsG * 4 + fatG * 9;
  const stated = bounded(raw.calories, 0, 5000);
  const calories = stated !== null && fromMacros > 0 && Math.abs(stated - fromMacros) <= fromMacros * 0.2 ? stated : fromMacros;
  if (calories <= 0) return null;
  return { calories, proteinG, carbsG, fatG };
}

const isOneOf = <T extends string>(values: readonly T[], value: unknown): value is T => typeof value === "string" && (values as readonly string[]).includes(value);

/** The detected ingredients, cleaned: names trimmed, duplicates (same name, any case) merged, at most 40. */
export function normalizeDetection(answer: DetectionAnswer): Detection {
  const seen = new Set<string>();
  const ingredients: DetectedIngredient[] = [];
  for (const item of answer.ingredients ?? []) {
    const name = text(item?.name, FRIDGE_LIMITS.maxIngredientLength);
    const key = name.toLocaleLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    ingredients.push({ name, quantity: text(item.quantity, 60), category: isOneOf(INGREDIENT_CATEGORIES, item.category) ? item.category : "other" });
    if (ingredients.length >= FRIDGE_LIMITS.maxIngredients) break;
  }
  return { ingredients, note: text(answer.note) };
}

/** The meal plan, cleaned: incoherent or empty dishes dropped, numbers rounded and bounded, the day's total computed here. */
export function normalizeMealPlan(answer: MealPlanAnswer): MealPlan {
  const dishes: Dish[] = [];
  for (const dish of answer.dishes ?? []) {
    const nutritionValues = coherentNutrition(dish);
    const name = text(dish?.name, MAX_NAME);
    const steps = (dish?.steps ?? []).map((step) => text(step)).filter(Boolean).slice(0, 12);
    if (!nutritionValues || !name || steps.length === 0) continue;
    dishes.push({
      name,
      description: text(dish.description),
      mealType: isOneOf(MEAL_TYPES, dish.mealType) ? dish.mealType : "lunch",
      prepMinutes: bounded(dish.prepMinutes, 1, 240) ?? 20,
      difficulty: isOneOf(["easy", "medium", "hard"] as const, dish.difficulty) ? dish.difficulty : "easy",
      servings: bounded(dish.servings, 1, FRIDGE_LIMITS.maxServings) ?? 1,
      ...nutritionValues,
      ingredients: (dish.ingredients ?? [])
        .map((item) => ({
          name: text(item?.name, FRIDGE_LIMITS.maxIngredientLength),
          quantity: text(item?.quantity, 60),
          fromFridge: item?.fromFridge === true,
        }))
        .filter((item) => item.name)
        .slice(0, 25),
      steps,
    });
    if (dishes.length >= 6) break;
  }

  const meals: MealPlan["dayMenu"]["meals"] = [];
  for (const meal of answer.dayMenu?.meals ?? []) {
    const nutritionValues = coherentNutrition(meal);
    const dish = text(meal?.dish, MAX_NAME);
    if (!nutritionValues || !dish) continue;
    meals.push({ mealType: isOneOf(MEAL_TYPES, meal.mealType) ? meal.mealType : "snack", dish, ...nutritionValues });
    if (meals.length >= 6) break;
  }
  const total = meals.reduce<Nutrition>(
    (sum, meal) => ({
      calories: sum.calories + meal.calories,
      proteinG: sum.proteinG + meal.proteinG,
      carbsG: sum.carbsG + meal.carbsG,
      fatG: sum.fatG + meal.fatG,
    }),
    { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 },
  );

  return {
    dishes,
    dayMenu: { meals, total, summary: text(answer.dayMenu?.summary) },
    shoppingTips: (answer.shoppingTips ?? []).map((tip) => text(tip, 200)).filter(Boolean).slice(0, 5),
  };
}
