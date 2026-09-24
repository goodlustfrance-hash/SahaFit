import { describe, expect, it } from "vitest";

import { calorieView, completedSets, metForMove, movesNotSaved, notSavedReason, roundsParts, saveMessage } from "./summary-model";

import type { HiitCalorieEstimate, HiitSummary } from "../../model/types";

const summary = (patch: Partial<HiitSummary> = {}): HiitSummary => ({
  elapsedMs: 250_000,
  activeMs: 230_000,
  pausedMs: 10_000,
  effortMs: 160_000,
  restMs: 70_000,
  warmupMs: 0,
  cooldownMs: 0,
  roundsCompleted: 8,
  roundsPlanned: 8,
  completedPlan: true,
  perMove: [{ move: "burpee", effortMs: 160_000, sets: Array.from({ length: 8 }, () => ({ plannedMs: 20_000, doneMs: 20_000 })) }],
  perKind: { prepare: 10_000, warmup: 0, work: 160_000, rest: 70_000, block_rest: 0, cooldown: 0 },
  ...patch,
});

const stored: HiitCalorieEstimate = { status: "estimated", reason: null, totalKcal: 50, activeKcal: 40, model: "compendium-hiit-v1" };

describe("calorieView", () => {
  it("shows the estimate stored at the finish first, whatever the weight now", () => {
    expect(calorieView(summary(), stored, { status: "guest", weightKg: null })).toEqual({
      kind: "estimated",
      activeKcal: 40,
      totalKcal: 50,
      source: "saved",
      weightKg: null,
      record: null,
    });
  });

  it("estimates with the real profile weight when nothing was stored, and asks to record it", () => {
    const view = calorieView(summary(), null, { status: "ready", weightKg: 70 });
    expect(view.kind).toBe("estimated");
    if (view.kind !== "estimated") return;
    expect(view.source).toBe("profile");
    expect(view.weightKg).toBe(70);
    expect(view.activeKcal).toBeGreaterThan(0);
    expect(view.totalKcal).toBeGreaterThan(view.activeKcal);
    expect(view.record).toMatchObject({ status: "estimated", model: "compendium-hiit-v1" });
    // A stored "no weight" is replaced once the weight is known
    const later = calorieView(summary(), { ...stored, status: "unavailable", reason: "no_weight", totalKcal: null, activeKcal: null }, { status: "cached", weightKg: 70 });
    expect(later.kind).toBe("estimated");
  });

  it("never uses a default weight: '—' with the reason the user can act on", () => {
    expect(calorieView(summary(), null, { status: "guest", weightKg: null })).toEqual({ kind: "unavailable", reason: "guest" });
    expect(calorieView(summary(), null, { status: "missing", weightKg: null })).toEqual({ kind: "unavailable", reason: "missing" });
    expect(calorieView(summary(), null, { status: "loading", weightKg: null })).toEqual({ kind: "unavailable", reason: "loading" });
    expect(calorieView(summary(), null, { status: "error", weightKg: null })).toEqual({ kind: "unavailable", reason: "error" });
    // "ready" without a number is not a weight
    expect(calorieView(summary(), null, { status: "ready", weightKg: null })).toEqual({ kind: "unavailable", reason: "missing" });
  });

  it("says there was no effort before asking for a weight", () => {
    const perKind = { prepare: 10_000, warmup: 60_000, work: 0, rest: 0, block_rest: 0, cooldown: 0 };
    const idle = summary({ effortMs: 0, perMove: [], perKind });
    expect(calorieView(idle, null, { status: "guest", weightKg: null })).toEqual({ kind: "unavailable", reason: "no_effort" });
    expect(calorieView(idle, null, { status: "ready", weightKg: 70 })).toEqual({ kind: "unavailable", reason: "no_effort" });
  });

  it("never lets a corrupted number through", () => {
    const broken = summary({ perMove: [{ move: "burpee", effortMs: Number.NaN, sets: [] }], perKind: { ...summary().perKind, work: Number.POSITIVE_INFINITY } });
    expect(calorieView(broken, null, { status: "ready", weightKg: 70 })).toEqual({ kind: "unavailable", reason: "no_effort" });
    expect(calorieView(summary(), { ...stored, activeKcal: Number.NaN }, { status: "guest", weightKg: null })).toEqual({ kind: "unavailable", reason: "guest" });
  });
});

describe("saveMessage", () => {
  it("says where the session is kept", () => {
    expect(saveMessage("saved", { signedIn: true, online: true })).toBe("save_account");
    expect(saveMessage("saved", { signedIn: true, online: false })).toBe("save_offline");
    expect(saveMessage("saved", { signedIn: false, online: true })).toBe("save_guest");
    expect(saveMessage("nothing_to_save", { signedIn: true, online: true })).toBe("save_nothing");
    expect(saveMessage("failed", { signedIn: false, online: false })).toBe("save_failed");
  });

  it("never asks to sign in while the account is still loading: only 'kept on this device'", () => {
    // The auth session is not answered yet: signedIn is false only because it is not known
    expect(saveMessage("saved", { signedIn: false, online: true, ownerKnown: false })).toBe("save_device");
    expect(saveMessage("saved", { signedIn: false, online: false, ownerKnown: false })).toBe("save_device");
    // Once known, the usual sentences
    expect(saveMessage("saved", { signedIn: false, online: true, ownerKnown: true })).toBe("save_guest");
    expect(saveMessage("saved", { signedIn: true, online: true, ownerKnown: true })).toBe("save_account");
    // Failures and empty sessions do not depend on the account
    expect(saveMessage("failed", { signedIn: false, online: true, ownerKnown: false })).toBe("save_failed");
    expect(saveMessage("nothing_to_save", { signedIn: false, online: true, ownerKnown: false })).toBe("save_nothing");
  });
});

describe("moves and rounds", () => {
  it("lists the moves done that are not saved as exercises (no exercise id)", () => {
    const withTwo = summary({
      perMove: [
        { move: "burpee", effortMs: 80_000, sets: [{ plannedMs: 20_000, doneMs: 20_000 }] },
        { move: "jumping_jack", effortMs: 80_000, sets: [{ plannedMs: 20_000, doneMs: 20_000 }] },
        { move: "squat", effortMs: 500, sets: [{ plannedMs: 20_000, doneMs: 500 }] },
      ],
    });
    const catalog = {
      burpee: { exerciseId: "ex-1", nameFr: "Burpees", nameEn: "Burpees" },
      jumping_jack: { exerciseId: null, nameFr: "Jumping jacks", nameEn: "Jumping jacks" },
    };
    // The squat pass was under 1 s: not a saved set, so not listed either
    expect(movesNotSaved(withTwo, catalog)).toEqual(["jumping_jack"]);
  });

  it("says a move is not in the library only when the library, read now, confirms it", () => {
    const library = {
      burpee: { exerciseId: "ex-1" },
      jumping_jack: { exerciseId: null },
      skater: { exerciseId: null },
    };
    expect(notSavedReason(["jumping_jack", "skater"], library)).toBe("missing");
    // Library unreachable (render failed, offline): the cause is unknown, never "not in the library"
    expect(notSavedReason(["jumping_jack"], null)).toBe("not_linked");
    expect(notSavedReason(["burpee", "squat"], {})).toBe("not_linked");
    // Burpee has a row today: its id was missing at the start (lookup failed, or the row was added since)
    expect(notSavedReason(["burpee"], library)).toBe("not_linked");
    expect(notSavedReason(["jumping_jack", "burpee"], library)).toBe("not_linked");
    // A move the catalog no longer knows: not confirmed missing either
    expect(notSavedReason(["old_move"], library)).toBe("not_linked");
    expect(notSavedReason(["constructor"], library)).toBe("not_linked");
  });

  it("counts full sets and shows the rounds", () => {
    expect(completedSets([{ plannedMs: 20_000, doneMs: 20_000 }, { plannedMs: 20_000, doneMs: 12_000 }])).toBe(1);
    expect(roundsParts(summary({ roundsCompleted: 5, roundsPlanned: 8 }))).toEqual({ done: "5", planned: "8" });
    expect(roundsParts(summary({ roundsCompleted: Number.NaN }))).toEqual({ done: "—", planned: "8" });
  });

  it("knows the MET of catalog moves only", () => {
    expect(metForMove("burpee")).toBe(11);
    expect(metForMove("constructor")).toBeNull();
    expect(metForMove("unknown_move")).toBeNull();
  });
});
