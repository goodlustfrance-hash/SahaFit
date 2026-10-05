import { describe, expect, it } from "vitest";

import { allowanceFrom, canUse, FREE_FRIDGE_USES, fridgeUseKind } from "./fridge-quota";

describe("fridge free allowance", () => {
  it("offers 2 photo analyses and 2 menus (the messages quote one {total} for both)", () => {
    expect(FREE_FRIDGE_USES).toEqual({ analyses: 2, menus: 2 });
  });

  it("spends an analysis on a detection or a plate, and a menu on a cook", () => {
    expect(fridgeUseKind("detect")).toBe("analyses");
    expect(fridgeUseKind("plate")).toBe("analyses");
    expect(fridgeUseKind("cook")).toBe("menus");
  });

  it("counts what is left from what was used, never below zero", () => {
    expect(allowanceFrom(null, false)).toEqual({ unlimited: false, analysesLeft: 2, menusLeft: 2, credits: 0, monthly: null });
    expect(allowanceFrom({ analyses: 1, menus: 0 }, false)).toEqual({ unlimited: false, analysesLeft: 1, menusLeft: 2, credits: 0, monthly: null });
    expect(allowanceFrom({ analyses: 2, menus: 5 }, false, 12)).toEqual({ unlimited: false, analysesLeft: 0, menusLeft: 0, credits: 12, monthly: null });
  });

  it("stops a kind once used up, except for an admin or a premium member", () => {
    const used = allowanceFrom({ analyses: 2, menus: 1 }, false);
    expect(canUse(used, "analyses")).toBe(false);
    expect(canUse(used, "menus")).toBe(true);
    expect(canUse(allowanceFrom({ analyses: 9, menus: 9 }, true), "analyses")).toBe(true);
  });

  it("lets a Premium member use the uses of the month, then credits", () => {
    const month = allowanceFrom({ analyses: 2, menus: 2 }, false, 0, { used: 29, limit: 30 });
    expect(month.monthly).toEqual({ left: 1, limit: 30 });
    expect(canUse(month, "menus")).toBe(true);
    const done = allowanceFrom({ analyses: 2, menus: 2 }, false, 0, { used: 31, limit: 30 });
    expect(done.monthly).toEqual({ left: 0, limit: 30 });
    expect(canUse(done, "analyses")).toBe(false);
    expect(canUse({ ...done, credits: 5 }, "analyses")).toBe(true);
  });

  it("goes on with bought credits once the free uses are taken (5 credits a use)", () => {
    expect(canUse(allowanceFrom({ analyses: 2, menus: 2 }, false, 5), "analyses")).toBe(true);
    expect(canUse(allowanceFrom({ analyses: 2, menus: 2 }, false, 4), "menus")).toBe(false);
  });
});
