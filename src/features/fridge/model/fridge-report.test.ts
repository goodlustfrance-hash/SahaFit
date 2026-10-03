import { describe, expect, it } from "vitest";

import { chefReportKey, dishesReportText, menuReportText, plateReportText } from "./fridge-report";

import type { MealPlan, PlateEstimate } from "./fridge-schema";

const NUTRITION = { calories: 520, proteinG: 40, carbsG: 50, fatG: 17 };

const plan: MealPlan = {
  dishes: [
    {
      ...NUTRITION,
      name: "Poulet au curry",
      description: "Rapide et doux.",
      mealType: "lunch",
      prepMinutes: 20,
      difficulty: "easy",
      servings: 1,
      ingredients: [
        { name: "blanc de poulet", quantity: "150 g", fromFridge: true },
        { name: "curry", quantity: "", fromFridge: false },
      ],
      steps: ["Coupe le poulet.", "Fais-le dorer avec le curry."],
    },
  ],
  dayMenu: {
    meals: [
      { ...NUTRITION, mealType: "lunch", dish: "Poulet au curry" },
      { ...NUTRITION, calories: 300, mealType: "dinner", dish: "Soupe de légumes" },
    ],
    total: { ...NUTRITION, calories: 820 },
    summary: "Une journée riche en protéines.",
  },
  shoppingTips: ["Ajoute du riz complet."],
};

describe("dishesReportText", () => {
  it("writes each dish with its ingredients and numbered steps, then the shopping tips", () => {
    expect(dishesReportText(plan)).toBe(
      [
        "Poulet au curry (lunch, 520 kcal)",
        "Rapide et doux.",
        "150 g blanc de poulet, curry",
        "1. Coupe le poulet.",
        "2. Fais-le dorer avec le curry.",
        "",
        "+ Ajoute du riz complet.",
      ].join("\n"),
    );
    expect(dishesReportText({ ...plan, shoppingTips: [] })).not.toContain("+ ");
  });
});

describe("menuReportText", () => {
  it("writes one meal a line, then the summary", () => {
    expect(menuReportText(plan.dayMenu)).toBe(
      "lunch: Poulet au curry (520 kcal)\ndinner: Soupe de légumes (300 kcal)\nUne journée riche en protéines.",
    );
  });
});

const estimate: PlateEstimate = {
  name: "Poulet et riz",
  description: "Un blanc de poulet grillé avec du riz.",
  portion: "environ 300 g",
  components: [
    { name: "riz blanc", quantity: "150 g", calories: 195, proteinG: 4, carbsG: 43, fatG: 0 },
    { name: "huile", quantity: "", calories: 90, proteinG: 0, carbsG: 0, fatG: 10 },
  ],
  total: { calories: 285, proteinG: 4, carbsG: 43, fatG: 10 },
  confidence: "medium",
  note: "L'huile n'est pas visible.",
};

describe("plateReportText", () => {
  it("writes the dish with its portion and total, its macros, one component a line, then the confidence and the note", () => {
    expect(plateReportText(estimate)).toBe(
      [
        "Poulet et riz (environ 300 g, 285 kcal)",
        "Un blanc de poulet grillé avec du riz.",
        "protein 4 g, carbs 43 g, fat 10 g",
        "- 150 g riz blanc (195 kcal)",
        "- huile (90 kcal)",
        "confidence: medium",
        "L'huile n'est pas visible.",
      ].join("\n"),
    );
  });

  it("leaves out what the model did not write", () => {
    const text = plateReportText({ ...estimate, description: "", portion: "", note: "" });
    expect(text.startsWith("Poulet et riz (285 kcal)\nprotein 4 g")).toBe(true);
    expect(text.endsWith("confidence: medium")).toBe(true);
  });
});

describe("chefReportKey", () => {
  it("is the same for the same result and differs for another result or the other list", () => {
    const menu = menuReportText(plan.dayMenu);
    expect(chefReportKey("menu", menu)).toBe(chefReportKey("menu", menu));
    expect(chefReportKey("menu", menu)).not.toBe(chefReportKey("menu", `${menu}!`));
    expect(chefReportKey("menu", menu)).not.toBe(chefReportKey("dishes", menu));
    expect(chefReportKey("plate", menu)).not.toBe(chefReportKey("menu", menu));
  });
});
