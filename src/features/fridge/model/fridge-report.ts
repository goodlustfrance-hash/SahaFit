import type { MealPlan, PlateEstimate } from "./fridge-schema";

/**
 * The Chef IA results as text for a report (POST /api/ai/report): what the member saw, in their language. The Chef IA
 * keeps nothing on the server, so the app sends the text itself (cut at 4000 characters).
 */

/** The dishes with their ingredients and steps, then the shopping tips that complete them. */
export function dishesReportText({ dishes, shoppingTips }: Pick<MealPlan, "dishes" | "shoppingTips">): string {
  const blocks = dishes.map((dish) =>
    [
      `${dish.name} (${dish.mealType}, ${dish.calories} kcal)`,
      dish.description,
      dish.ingredients.map((item) => [item.quantity, item.name].filter(Boolean).join(" ")).join(", "),
      ...dish.steps.map((step, index) => `${index + 1}. ${step}`),
    ]
      .filter(Boolean)
      .join("\n"),
  );
  if (shoppingTips.length) blocks.push(shoppingTips.map((tip) => `+ ${tip}`).join("\n"));
  return blocks.join("\n\n");
}

/** The day menu, one meal a line, then its summary. */
export function menuReportText(menu: MealPlan["dayMenu"]): string {
  return [...menu.meals.map((meal) => `${meal.mealType}: ${meal.dish} (${meal.calories} kcal)`), menu.summary].filter(Boolean).join("\n");
}

/** The plate estimate: the dish with its portion and total, the components one a line, then the confidence and the note. */
export function plateReportText({ name, description, portion, components, total, confidence, note }: PlateEstimate): string {
  return [
    `${name} (${[portion, `${total.calories} kcal`].filter(Boolean).join(", ")})`,
    description,
    `protein ${total.proteinG} g, carbs ${total.carbsG} g, fat ${total.fatG} g`,
    ...components.map((item) => `- ${[item.quantity, item.name].filter(Boolean).join(" ")} (${item.calories} kcal)`),
    `confidence: ${confidence}`,
    note,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Tells one result from the next (FNV-1a of its text): a new menu can be reported, the same one shows as reported. */
export function chefReportKey(kind: "dishes" | "menu" | "plate", text: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `chef:${kind}:${text.length}:${hash.toString(36)}`;
}
