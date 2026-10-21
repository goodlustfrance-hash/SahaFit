import { describe, expect, it } from "vitest";

import { foldLabels, guestWorkouts, isHiddenInIosApp, OTHERS_ROW, usageByLabel, usageTotal } from "./usage-totals";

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

  it("sums a hidden kind in a last \"Autres\" row, and stays fast on many labels", () => {
    const hidden = [...rows, { event: "guest_start", label: "android", count: 20 }, { event: "guest_finish", label: "android", count: 4 }];
    expect(guestWorkouts(hidden, isHiddenInIosApp)).toEqual([
      { label: "builder", started: 9, finished: 5 },
      { label: "rounds", started: 0, finished: 1 },
      { label: OTHERS_ROW, started: 20, finished: 4 },
    ]);
    // Labels stored before they were checked: one pass with a Map, never a search per label
    const many = Array.from({ length: 50_000 }, (_, i) => [
      { event: "guest_start", label: `l${i}`, count: 1 },
      { event: "guest_finish", label: `l${i}`, count: 1 },
    ]).flat();
    const table = guestWorkouts(many);
    expect(table).toHaveLength(50_000);
    expect(table.every((row) => row.started === 1 && row.finished === 1)).toBe(true);
  });
});

describe("foldLabels", () => {
  const list = (...counts: number[]) => counts.map((count, i) => ({ label: `s${i}`, count }));

  it("keeps the largest labels one by one and sums the rest in one row", () => {
    expect(foldLabels(list(9, 8, 7, 6), { max: 2 })).toEqual([
      { label: "s0", count: 9 },
      { label: "s1", count: 8 },
      { label: OTHERS_ROW, count: 13 },
    ]);
    expect(foldLabels(list(9, 8), { max: 2 })).toEqual(list(9, 8));
    expect(foldLabels([])).toEqual([]);
  });

  it("never shows a label counted fewer times than the minimum", () => {
    expect(foldLabels(list(5, 3, 2, 1), { min: 3 })).toEqual([...list(5, 3), { label: OTHERS_ROW, count: 3 }]);
  });

  it("sums the hidden labels there too, the next ones taking their place", () => {
    const rows = [
      { label: "com.google.android.gm", count: 50 },
      { label: "instagram", count: 20 },
      { label: "stripe", count: 10 },
      { label: "google.com", count: 5 },
    ];
    expect(foldLabels(rows, { max: 2, hide: isHiddenInIosApp })).toEqual([
      { label: "instagram", count: 20 },
      { label: "google.com", count: 5 },
      { label: OTHERS_ROW, count: 60 },
    ]);
  });
});

describe("isHiddenInIosApp", () => {
  it("hides Android, the APK, Stripe and Google Play, and nothing else", () => {
    for (const label of ["com.google.android.gm", "android-app", "sahafit-apk", "STRIPE", "checkout.stripe.com", "play.google.com"]) {
      expect(isHiddenInIosApp(label)).toBe(true);
    }
    for (const label of ["instagram", "google.com", "direct", "apple", "gps", ""]) expect(isHiddenInIosApp(label)).toBe(false);
  });
});
