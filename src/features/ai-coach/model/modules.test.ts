import { describe, expect, it } from "vitest";

import { AI_MODULE_IDS, aiModuleHref, isAiModuleId, moduleLink, parseModuleLinks } from "./modules";

describe("AI coach modules", () => {
  it("builds localised links inside the app only", () => {
    expect(aiModuleHref("fridge", "fr")).toBe("/fr/tools/chef-ia");
    expect(aiModuleHref("workout_builder", "ar")).toBe("/ar/seance");
    for (const id of AI_MODULE_IDS) expect(aiModuleHref(id, "en")).toMatch(/^\/en\/[a-z]/);
  });

  it("recognises only the known module ids", () => {
    expect(isAiModuleId("hiit")).toBe(true);
    expect(isAiModuleId("toString")).toBe(false);
    expect(isAiModuleId("https://evil.example")).toBe(false);
    expect(isAiModuleId(3)).toBe(false);
  });

  it("keeps button labels short and falls back to the id", () => {
    expect(moduleLink("fridge", "  Ouvrir   le Chef IA ", "fr").label).toBe("Ouvrir le Chef IA");
    expect(moduleLink("fridge", "x".repeat(100), "fr").label).toHaveLength(60);
    expect(moduleLink("hiit", "  ", "fr").label).toBe("hiit");
  });

  it("reads stored links and drops unknown or malformed entries", () => {
    const stored = [{ module: "running", label: "Courir" }, { module: "nope", label: "x" }, null, "fridge", { module: "fridge" }];
    expect(parseModuleLinks(stored, "es")).toEqual([
      { module: "running", href: "/es/running", label: "Courir" },
      { module: "fridge", href: "/es/tools/chef-ia", label: "fridge" },
    ]);
    expect(parseModuleLinks(null, "fr")).toEqual([]);
  });
});
