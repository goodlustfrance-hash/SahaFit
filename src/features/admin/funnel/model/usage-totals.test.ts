import { describe, expect, it } from "vitest";

import { guestWorkouts, usageByLabel, usageTotal } from "./usage-totals";

const rows = [
  { event: "visit", label: "direct", count: 12 },
  { event: "visit", label: "instagram", count: 30 },
  { event: "visit", label: "google.com", count: 12 },
  { event: "signup", label: "email", count: 4 },
  { event: "guest_start", label: "builder", count: 9 },
  { event: "guest_finish", label: "builder", count: 5 },
  { event: "guest_finish", label: "rounds", count: 1 },
];

describe("usage totals", () => {
  it("lists one event by label, the largest first, ties by label", () => {
    expect(usageByLabel(rows, "visit")).toEqual([
      { label: "instagram", count: 30 },
      { label: "direct", count: 12 },
      { label: "google.com", count: 12 },
    ]);
    expect(usageByLabel(rows, "paywall")).toEqual([]);
  });

  it("adds the rows of the same label (several days)", () => {
    expect(usageByLabel([...rows, { event: "signup", label: "email", count: 2 }], "signup")).toEqual([{ label: "email", count: 6 }]);
    expect(usageTotal(rows, "visit")).toBe(54);
    expect(usageTotal(rows, "offers")).toBe(0);
  });

  it("puts the started and finished workouts without an account side by side", () => {
    expect(guestWorkouts(rows)).toEqual([
      { label: "builder", started: 9, finished: 5 },
      // Finished in the period, started the day before it
      { label: "rounds", started: 0, finished: 1 },
    ]);
  });
});
