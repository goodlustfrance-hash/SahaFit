import { describe, expect, it } from "vitest";

import { defaultSettings, sanitizeSettings } from "./settings";
import {
  HIIT_ID_PREFIX,
  catalogEntry,
  finishRun,
  heartbeat,
  isHiitSessionId,
  pauseRun,
  planPosition,
  rateRun,
  rawPlanPosition,
  recoverRun,
  resumeRun,
  sanitizeRun,
  seekRun,
  startRun,
  tickRun,
} from "./session";
import { compilePlan } from "./plan";

import type { HiitCatalogEntry, HiitRun } from "./types";

const T0 = 1_700_000_000_000;
const SETTINGS = sanitizeSettings({ ...defaultSettings(), moves: ["burpee"] });
// Tabata, 1 block, prepare 10 s: 240 s in total; work 1 is [10 s, 30 s)
const PLAN = compilePlan(SETTINGS);
const CATALOG: Record<string, HiitCatalogEntry> = {
  burpee: { exerciseId: "ex-burpee", nameFr: "Burpees", nameEn: "Burpees" },
  squat: { exerciseId: null, nameFr: "Squat", nameEn: "Squat" },
};

const start = () => startRun(SETTINGS, CATALOG, T0, "hiit-1");
const at = (ms: number) => T0 + ms;

describe("startRun", () => {
  it("starts running at the tap, at plan time 0", () => {
    const run = start();
    expect(run).toMatchObject({
      v: 1,
      id: "hiit-1",
      status: "running",
      startedAt: T0,
      endedAt: null,
      lived: [],
      segmentFrom: 0,
      clock: { accumulatedMs: 0, runningSince: T0 },
      lastAliveAt: T0,
      rating: null,
    });
    expect(planPosition(run, PLAN, T0)).toBe(0);
  });

  it("adds the hiit- prefix to the id when missing", () => {
    expect(startRun(SETTINGS, CATALOG, T0, "abc").id).toBe(`${HIIT_ID_PREFIX}abc`);
    expect(isHiitSessionId("hiit-abc")).toBe(true);
    expect(isHiitSessionId("local-1")).toBe(false);
    expect(isHiitSessionId(undefined)).toBe(false);
  });

  it("freezes a sanitized copy of the settings and keeps only the catalog of the moves used", () => {
    const settings = { ...SETTINGS, moves: ["burpee", "ghost"] };
    const catalog = { ...CATALOG, ghost: { nameFr: 3 } as unknown as HiitCatalogEntry, unused: CATALOG.burpee };
    const run = startRun(settings, catalog, T0, "hiit-1");
    settings.moves.push("squat");
    expect(run.settings.moves).toEqual(["burpee", "ghost"]);
    expect(Object.keys(run.catalog)).toEqual(["burpee"]);
    expect(catalogEntry(run, "burpee")).toEqual(CATALOG.burpee);
    expect(catalogEntry(run, "ghost")).toBeNull();
    // Inherited properties are never catalog entries
    expect(catalogEntry(run, "constructor")).toBeNull();
  });
});

describe("pause and resume", () => {
  it("counts only active time in plan time (fake wall clock)", () => {
    let run = start();
    expect(planPosition(run, PLAN, at(5_000))).toBe(5_000);
    run = pauseRun(run, at(5_000));
    expect(run.status).toBe("paused");
    expect(run.lastAliveAt).toBe(at(5_000));
    expect(planPosition(run, PLAN, at(65_000))).toBe(5_000);
    run = resumeRun(run, at(65_000));
    expect(run.status).toBe("running");
    expect(planPosition(run, PLAN, at(70_000))).toBe(10_000);
    run = pauseRun(run, at(80_000));
    run = resumeRun(run, at(200_000));
    expect(planPosition(run, PLAN, at(205_000))).toBe(25_000);
  });

  it("ignores a pause of a paused run and a resume of a running run", () => {
    const run = start();
    expect(resumeRun(run, at(1_000))).toBe(run);
    const paused = pauseRun(run, at(1_000));
    expect(pauseRun(paused, at(2_000))).toBe(paused);
    expect(pauseRun(run, Number.NaN)).toBe(run);
  });

  it("finishes at the exact end instead of pausing when the end was already reached (with the plan)", () => {
    const run = pauseRun(start(), at(250_000), PLAN);
    expect(run.status).toBe("finished");
    expect(run.endedAt).toBe(at(240_000));
  });

  it("finishes at the pause when resuming a run paused at the end (with the plan)", () => {
    const paused = pauseRun(start(), at(245_000));
    const run = resumeRun(paused, at(300_000), PLAN);
    expect(run.status).toBe("finished");
    expect(run.endedAt).toBe(at(245_000));
    expect(run.lived).toEqual([{ from: 0, to: 240_000 }]);
  });
});

describe("tickRun", () => {
  it("returns the same object until the end", () => {
    const run = start();
    expect(tickRun(run, PLAN, at(100_000))).toBe(run);
    expect(tickRun(run, PLAN, at(239_999))).toBe(run);
    const paused = pauseRun(run, at(10_000));
    expect(tickRun(paused, PLAN, at(900_000))).toBe(paused);
  });

  it("auto-finishes with endedAt = the exact wall time of the end, not the tick time", () => {
    const run = tickRun(start(), PLAN, at(240_730));
    expect(run.status).toBe("finished");
    expect(run.endedAt).toBe(at(240_000));
    expect(run.lived).toEqual([{ from: 0, to: 240_000 }]);
    expect(run.clock).toEqual({ accumulatedMs: 0, runningSince: null });
    expect(planPosition(run, PLAN, at(999_999))).toBe(240_000);
    expect(tickRun(run, PLAN, at(999_999))).toBe(run);
  });

  it("dates the end exactly after pauses and a late tick (hidden page)", () => {
    let run = pauseRun(start(), at(50_000));
    run = resumeRun(run, at(110_000));
    // The page was hidden: the next tick comes 5 minutes after the end
    run = tickRun(run, PLAN, at(600_000));
    expect(run.endedAt).toBe(at(300_000));
  });

  it("dates the end exactly when the heartbeat folded the clock in between", () => {
    let run = heartbeat(start(), at(200_000));
    run = heartbeat(run, at(260_000));
    run = tickRun(run, PLAN, at(270_000));
    expect(run.endedAt).toBe(at(240_000));
  });

  it("never goes negative or back when the device clock is set back", () => {
    let run = heartbeat(start(), at(5_000));
    expect(planPosition(run, PLAN, at(-60_000))).toBe(5_000);
    run = tickRun(run, PLAN, at(-60_000));
    expect(run.status).toBe("running");
    expect(planPosition(run, PLAN, at(-60_000))).toBe(5_000);
    expect(planPosition(run, PLAN, at(-59_000))).toBe(6_000);
    // A set-back before any fold is never negative either
    expect(planPosition(start(), PLAN, T0 - 3_600_000)).toBe(0);
  });
});

describe("seekRun", () => {
  it("jumps forward: the skipped plan time is not lived", () => {
    let run = start();
    run = seekRun(run, PLAN, at(15_000), 30_000);
    expect(run.lived).toEqual([{ from: 0, to: 15_000 }]);
    expect(run.segmentFrom).toBe(30_000);
    expect(planPosition(run, PLAN, at(15_000))).toBe(30_000);
    expect(planPosition(run, PLAN, at(20_000))).toBe(35_000);
  });

  it("jumps back: the plan time is lived again (segments overlap)", () => {
    let run = start();
    run = seekRun(run, PLAN, at(25_000), 10_000);
    expect(run.lived).toEqual([{ from: 0, to: 25_000 }]);
    expect(planPosition(run, PLAN, at(30_000))).toBe(15_000);
    run = seekRun(run, PLAN, at(50_000), 10_000);
    expect(run.lived).toEqual([
      { from: 0, to: 25_000 },
      { from: 10_000, to: 35_000 },
    ]);
  });

  it("keeps a paused run paused, and its pause time", () => {
    let run = pauseRun(start(), at(15_000));
    run = seekRun(run, PLAN, at(40_000), 30_000);
    expect(run.status).toBe("paused");
    expect(run.clock).toEqual({ accumulatedMs: 0, runningSince: null });
    expect(run.lastAliveAt).toBe(at(15_000));
    expect(planPosition(run, PLAN, at(90_000))).toBe(30_000);
    run = resumeRun(run, at(100_000));
    expect(planPosition(run, PLAN, at(101_000))).toBe(31_000);
  });

  it("clamps the target and ignores a seek to the current position", () => {
    const run = start();
    expect(seekRun(run, PLAN, at(12_000), 12_000)).toBe(run);
    const back = seekRun(run, PLAN, at(12_000), -500);
    expect(back.segmentFrom).toBe(0);
    expect(seekRun(run, PLAN, at(12_000), Number.NaN)).toBe(run);
  });

  it("finishes the session when seeking to the end (next on the last interval)", () => {
    const run = seekRun(start(), PLAN, at(225_000), 240_000);
    expect(run.status).toBe("finished");
    expect(run.endedAt).toBe(at(225_000));
    expect(run.lived).toEqual([{ from: 0, to: 225_000 }]);
  });

  it("does nothing on a finished run", () => {
    const run = finishRun(start(), PLAN, at(20_000));
    expect(seekRun(run, PLAN, at(30_000), 0)).toBe(run);
  });
});

describe("finishRun", () => {
  it("closes the open segment and ends now for a running run", () => {
    const run = finishRun(start(), PLAN, at(25_000));
    expect(run).toMatchObject({ status: "finished", endedAt: at(25_000), lived: [{ from: 0, to: 25_000 }], segmentFrom: 25_000 });
    expect(rawPlanPosition(run, at(90_000))).toBe(25_000);
    expect(finishRun(run, PLAN, at(99_000))).toBe(run);
  });

  it("ends a paused run at its pause (the wait before the tap is not part of the workout)", () => {
    let run = pauseRun(start(), at(25_000));
    run = heartbeat(run, at(40_000));
    run = finishRun(run, PLAN, at(400_000));
    expect(run.endedAt).toBe(at(25_000));
    expect(run.lived).toEqual([{ from: 0, to: 25_000 }]);
  });

  it("ends at the exact plan end when it was reached before the tap", () => {
    const run = finishRun(start(), PLAN, at(250_000));
    expect(run.endedAt).toBe(at(240_000));
    expect(run.lived).toEqual([{ from: 0, to: 240_000 }]);
  });
});

describe("heartbeat", () => {
  it("records the alive time and folds the clock without changing the position", () => {
    const run = heartbeat(start(), at(5_000));
    expect(run.lastAliveAt).toBe(at(5_000));
    expect(run.clock).toEqual({ accumulatedMs: 5_000, runningSince: at(5_000) });
    expect(planPosition(run, PLAN, at(7_000))).toBe(7_000);
  });

  it("does not move a paused or finished run", () => {
    const paused = pauseRun(start(), at(5_000));
    expect(heartbeat(paused, at(10_000))).toBe(paused);
    const finished = finishRun(start(), PLAN, at(5_000));
    expect(heartbeat(finished, at(10_000))).toBe(finished);
  });
});

describe("recoverRun", () => {
  it("pauses a running run at its last heartbeat: nothing after it is counted", () => {
    let run = heartbeat(start(), at(5_000));
    run = heartbeat(run, at(10_000));
    // The page is killed at +12 s and reloaded 10 minutes later
    const recovered = recoverRun(run, at(600_000), PLAN);
    expect(recovered.status).toBe("paused");
    expect(recovered.lastAliveAt).toBe(at(10_000));
    expect(planPosition(recovered, PLAN, at(600_000))).toBe(10_000);
    // Finishing from the recovery card ends the session at the last heartbeat
    const finished = finishRun(recovered, PLAN, at(700_000));
    expect(finished.endedAt).toBe(at(10_000));
    expect(finished.lived).toEqual([{ from: 0, to: 10_000 }]);
  });

  it("counts from the last resume when there was no heartbeat since", () => {
    let run = pauseRun(start(), at(5_000));
    run = resumeRun(run, at(20_000));
    const recovered = recoverRun(run, at(900_000));
    expect(planPosition(recovered, PLAN, at(900_000))).toBe(5_000);
  });

  it("finishes at the exact end when the plan end was reached before the last heartbeat", () => {
    const run = heartbeat(start(), at(250_000));
    const recovered = recoverRun(run, at(900_000));
    expect(recovered.status).toBe("finished");
    expect(recovered.endedAt).toBe(at(240_000));
  });

  it("leaves paused and finished runs untouched", () => {
    const paused = pauseRun(start(), at(5_000));
    expect(recoverRun(paused, at(900_000))).toBe(paused);
    const finished = finishRun(start(), PLAN, at(5_000));
    expect(recoverRun(finished, at(900_000))).toBe(finished);
  });
});

describe("rateRun", () => {
  it("keeps an integer feeling from 1 to 5, anything else clears it", () => {
    const run = start();
    expect(rateRun(run, 4).rating).toBe(4);
    expect(rateRun(rateRun(run, 4), null).rating).toBeNull();
    for (const invalid of [0, 6, 2.5, Number.NaN]) expect(rateRun(run, invalid).rating).toBeNull();
    expect(rateRun(run, null)).toBe(run);
  });
});

describe("sanitizeRun", () => {
  it("round-trips a stored run through JSON", () => {
    let run: HiitRun = start();
    run = seekRun(run, PLAN, at(12_000), 30_000);
    run = heartbeat(run, at(20_000));
    const copy = sanitizeRun(JSON.parse(JSON.stringify(run)));
    expect(copy).toEqual(run);
    const finished = rateRun(finishRun(run, PLAN, at(30_000)), 5);
    expect(sanitizeRun(JSON.parse(JSON.stringify(finished)))).toEqual(finished);
  });

  it("rejects what cannot be used", () => {
    const valid = JSON.parse(JSON.stringify(start()));
    for (const raw of [
      null,
      "run",
      42,
      { ...valid, v: 2 },
      { ...valid, id: "local-1" },
      { ...valid, id: 7 },
      { ...valid, status: "done" },
      { ...valid, startedAt: "yesterday" },
      { ...valid, startedAt: Number.NaN },
    ]) {
      expect(sanitizeRun(raw)).toBeNull();
    }
  });

  it("repairs the fields of a corrupted run", () => {
    const raw = {
      ...JSON.parse(JSON.stringify(start())),
      settings: { format: "tabata", workS: 99, moves: ["burpee", "evil"] },
      lived: [{ from: -5, to: 20_000 }, { from: 30_000, to: 10_000 }, { from: 200_000, to: 900_000 }, "x", { from: "a", to: 1 }],
      segmentFrom: 9_999_999,
      clock: { accumulatedMs: -3, runningSince: "now" },
      lastAliveAt: Number.NaN,
      rating: 9,
      catalog: { burpee: { exerciseId: "", nameFr: "Burpees", nameEn: "Burpees" }, evil: { nameFr: 1 } },
    };
    const run = sanitizeRun(raw)!;
    expect(run.settings.workS).toBe(20);
    expect(run.lived).toEqual([
      { from: 0, to: 20_000 },
      { from: 200_000, to: 240_000 },
    ]);
    expect(run.segmentFrom).toBe(240_000);
    // A running run without a clock anchor cannot count time: it becomes paused
    expect(run.status).toBe("paused");
    expect(run.clock).toEqual({ accumulatedMs: 0, runningSince: null });
    expect(run.lastAliveAt).toBe(T0);
    expect(run.rating).toBeNull();
    expect(run.catalog).toEqual({ burpee: { exerciseId: null, nameFr: "Burpees", nameEn: "Burpees" } });
  });

  it("never raises the last alive time (a clock set back would then count time never lived)", () => {
    let run = heartbeat(start(), at(5_000));
    // Clock set back by one hour: the tick re-anchors, the next heartbeat is stamped before the start
    run = tickRun(run, PLAN, at(-3_600_000));
    run = heartbeat(run, at(-3_590_000));
    const recovered = recoverRun(sanitizeRun(JSON.parse(JSON.stringify(run)))!, at(-3_000_000), PLAN);
    expect(planPosition(recovered, PLAN, at(-3_000_000))).toBe(15_000);
  });

  it("rejects times a Date cannot hold", () => {
    const valid = JSON.parse(JSON.stringify(finishRun(start(), PLAN, at(20_000))));
    expect(sanitizeRun({ ...valid, startedAt: 1e20 })).toBeNull();
    expect(sanitizeRun({ ...valid, endedAt: 1e20 })!.endedAt).toBe(at(20_000));
  });

  it("gives a finished run without a valid end its last alive time", () => {
    const raw = { ...JSON.parse(JSON.stringify(finishRun(start(), PLAN, at(20_000)))), endedAt: null };
    expect(sanitizeRun(raw)!.endedAt).toBe(at(20_000));
  });
});
