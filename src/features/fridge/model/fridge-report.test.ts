import { describe, expect, it } from "vitest";

import { chefReportKey, dishesReportText, menuReportText } from "./fridge-report";

import type { MealPlan } from "./fridge-schema";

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

describe("chefReportKey", () => {
  it("is the same for the same result and differs for another result or the other list", () => {
    const menu = menuReportText(plan.dayMenu);
    expect(chefReportKey("menu", menu)).toBe(chefReportKey("menu", menu));
    expect(chefReportKey("menu", menu)).not.toBe(chefReportKey("menu", `${menu}!`));
    expect(chefReportKey("menu", menu)).not.toBe(chefReportKey("dishes", menu));
  });
});
