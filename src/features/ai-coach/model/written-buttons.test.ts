import { describe, expect, it } from "vitest";

import { defaultModuleLabel, splitWrittenButtons, withoutWrittenButtons } from "./written-buttons";

describe("splitWrittenButtons", () => {
  it("takes a button written as text out of the answer and keeps its module", () => {
    expect(splitWrittenButtons("Évalue d'abord tes besoins.\n\n[Buttons shown: calorie_calculator]")).toEqual({
      text: "Évalue d'abord tes besoins.",
      moduleIds: ["calorie_calculator"],
    });
  });

  it("reads several modules and the other ways of writing it, and drops unknown ids", () => {
    expect(splitWrittenButtons("Go ! [Boutons affichés : hiit, workout_builder] [open_module: https://evil.example, fridge]")).toEqual({
      text: "Go !",
      moduleIds: ["hiit", "workout_builder", "fridge"],
    });
  });

  it("leaves an answer without a marker as it is", () => {
    expect(splitWrittenButtons("Fais 3 séries de 10 [au poids du corps].")).toEqual({
      text: "Fais 3 séries de 10 [au poids du corps].",
      moduleIds: [],
    });
  });
});

describe("withoutWrittenButtons", () => {
  it("hides a marker still being written", () => {
    expect(withoutWrittenButtons("Souhaites-tu ajuster tes macros ?\n\n[Buttons shown: calo")).toBe("Souhaites-tu ajuster tes macros ?");
  });
});

describe("defaultModuleLabel", () => {
  it("names the button in the member's language", () => {
    expect(defaultModuleLabel("calorie_calculator", "fr")).toBe("Calculer mes calories");
    expect(defaultModuleLabel("calorie_calculator", "zh-CN")).toBe("计算我的热量");
    expect(defaultModuleLabel("calorie_calculator", "de")).toBe("Calculer mes calories");
  });
});
