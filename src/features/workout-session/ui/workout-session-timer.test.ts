import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/workout-builder", () => ({ useWorkoutSession: () => ({}) }));
vi.mock("@/features/workout-session/model/workout-session.store", () => ({ useWorkoutSessionStore: { getState: () => ({}) } }));
vi.mock("locales/client", () => ({ useI18n: () => (key: string) => key }));

const { isWorkoutPage } = await import("./workout-session-timer");

describe("isWorkoutPage", () => {
  it("is the custom workout page, with or without the locale, and the program sessions", () => {
    for (const path of ["/seance", "/fr/seance", "/zh-CN/seance/", "/workout", "/fr/programs/x/session/y"]) expect(isWorkoutPage(path)).toBe(true);
  });

  it("is not another page", () => {
    for (const path of ["/fr", "/fr/seances", "/fr/programs", "/fr/tools/seance", "/fr/pilates"]) expect(isWorkoutPage(path)).toBe(false);
  });
});
