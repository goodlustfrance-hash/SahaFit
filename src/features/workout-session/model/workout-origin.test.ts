import { beforeEach, describe, expect, it } from "vitest";

import { clearWorkoutOrigin, getWorkoutOrigin, setWorkoutOrigin } from "./workout-origin";

const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  },
});

describe("where the workout in progress comes from", () => {
  beforeEach(() => store.clear());

  it("brings the Resume bar back to the program session of that workout only", () => {
    setWorkoutOrigin({ workoutId: "w1", href: "/fr/programs/force/session/s1", programSessionId: "s1", sessionProgressId: "p1" });
    expect(getWorkoutOrigin("w1")?.href).toBe("/fr/programs/force/session/s1");
    // Another workout (started in the builder afterwards): back to the builder
    expect(getWorkoutOrigin("w2")).toBeNull();
    expect(getWorkoutOrigin(null)).toBeNull();
    clearWorkoutOrigin();
    expect(getWorkoutOrigin("w1")).toBeNull();
  });

  it("never sends the bar to another site", () => {
    store.set("sahafit:workout-origin", JSON.stringify({ workoutId: "w1", href: "https://evil.example", programSessionId: "s", sessionProgressId: "p" }));
    expect(getWorkoutOrigin("w1")).toBeNull();
    store.set("sahafit:workout-origin", "not json");
    expect(getWorkoutOrigin("w1")).toBeNull();
  });
});
