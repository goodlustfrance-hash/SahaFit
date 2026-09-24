/**
 * The run of one HIIT session: a pure, serializable state (stored in localStorage) updated reducer-style.
 *
 * Plan time only advances with the active clock: position = segmentFrom + active time of the open segment. A seek
 * ("next", "previous") or the finish closes the open segment into `lived`, the plan-time segments really done. Going back
 * re-lives plan time, and the summary sums the overlaps (the user really worked twice) instead of merging them.
 *
 * Nothing is ever invented:
 * - the automatic finish is dated at the exact wall time the plan end was reached (now − overshoot), not at the tick;
 * - after a reload or a killed page, a running run is paused at its last heartbeat: time after it is not counted;
 * - a paused run keeps its pause time in `lastAliveAt` (heartbeat does not move it), so finishing after a pause (or after
 *   a crash) ends the session at the pause, and the trailing wait is not part of the workout.
 * Every function returns the same object when nothing changes, so a store can compare references.
 */
import { sanitizeSettings } from "./settings";
import { compilePlan } from "./plan";
import { activeElapsed, foldClock, pauseClock, resumeClock, startClock } from "./clock";

import type { ClockState, CompiledPlan, HiitCatalogEntry, HiitRun, HiitRunStatus, HiitSettings } from "./types";

/** Prefix of every HIIT run id; the id is kept as the workout session primary key, so history can recognise HIIT sessions. */
export const HIIT_ID_PREFIX = "hiit-";
/** Bound on the stored segments (each seek adds one): far above any real session, it only protects against corrupted data. */
export const MAX_LIVED_SEGMENTS = 5000;
const MAX_ID_LENGTH = 100;
/** Largest time a Date can hold: beyond it toISOString() throws, so a stored run with such a time is unusable. */
const MAX_DATE_MS = 8.64e15;

export const isHiitSessionId = (id: unknown): id is string => typeof id === "string" && id.startsWith(HIIT_ID_PREFIX);

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const isFiniteNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const hasOwn = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key);

function sanitizeCatalogEntry(value: unknown): HiitCatalogEntry | null {
  if (!isRecord(value)) return null;
  const { exerciseId, nameFr, nameEn } = value;
  if (typeof nameFr !== "string" || typeof nameEn !== "string") return null;
  return {
    exerciseId: typeof exerciseId === "string" && exerciseId.trim() !== "" ? exerciseId : null,
    nameFr,
    nameEn,
  };
}

/** Copy of the catalog entries of the moves used (a move without an entry simply has no exercise to save). */
function snapshotCatalog(catalog: unknown, moves: readonly string[]): Record<string, HiitCatalogEntry> {
  const snapshot: Record<string, HiitCatalogEntry> = {};
  if (!isRecord(catalog)) return snapshot;
  for (const move of moves) {
    if (hasOwn(snapshot, move) || !hasOwn(catalog, move)) continue;
    const entry = sanitizeCatalogEntry(catalog[move]);
    if (entry) snapshot[move] = entry;
  }
  return snapshot;
}

/** Catalog entry of a move, ignoring inherited properties (a key such as "constructor" is not an entry). */
export function catalogEntry(run: Pick<HiitRun, "catalog">, move: string): HiitCatalogEntry | null {
  return isRecord(run.catalog) && hasOwn(run.catalog, move) ? run.catalog[move] : null;
}

/**
 * Starts a run at `now` (Date.now() of the Start tap). The settings are sanitized and frozen, the catalog reduced to the
 * moves used. The id gets the "hiit-" prefix when it does not have it.
 */
export function startRun(settings: HiitSettings, catalog: Record<string, HiitCatalogEntry>, now: number, id: string): HiitRun {
  const frozen = sanitizeSettings(settings);
  return {
    v: 1,
    id: isHiitSessionId(id) ? id : `${HIIT_ID_PREFIX}${id}`,
    settings: frozen,
    catalog: snapshotCatalog(catalog, frozen.moves),
    status: "running",
    startedAt: now,
    endedAt: null,
    lived: [],
    segmentFrom: 0,
    clock: startClock(now),
    lastAliveAt: now,
    rating: null,
  };
}

/** Plan position without the cap at the end of the plan (a finished run stays at the end of what it lived). */
export function rawPlanPosition(run: HiitRun, now: number): number {
  if (run.status === "finished") return run.segmentFrom;
  return run.segmentFrom + activeElapsed(run.clock, now);
}

/** Plan position in ms: min(segmentFrom + active time, totalMs). Use the uncapped value for cues (see cues.ts). */
export function planPosition(run: HiitRun, plan: CompiledPlan, now: number): number {
  return Math.max(0, Math.min(rawPlanPosition(run, now), plan.totalMs));
}

const PAUSED_CLOCK: ClockState = { accumulatedMs: 0, runningSince: null };

/** Closes the open segment at `endPos` and marks the run finished at `endedAt`. */
function finishAt(run: HiitRun, plan: CompiledPlan, endPos: number, endedAt: number, lastAliveAt: number): HiitRun {
  const from = Math.min(run.segmentFrom, plan.totalMs);
  const to = Math.max(from, Math.min(endPos, plan.totalMs));
  return {
    ...run,
    status: "finished",
    endedAt: Math.max(run.startedAt, endedAt),
    lived: to > from ? [...run.lived, { from, to }] : run.lived,
    segmentFrom: to,
    clock: PAUSED_CLOCK,
    lastAliveAt,
  };
}

/**
 * Advances a running run to `now`: finishes it when the plan end is reached, dated at the exact wall time of the end
 * (now − overshoot), and re-anchors the clock when the device clock was set back. Same object when nothing changes.
 */
export function tickRun(run: HiitRun, plan: CompiledPlan, now: number): HiitRun {
  if (run.status !== "running" || !Number.isFinite(now)) return run;
  let current = run;
  if (run.clock.runningSince !== null && now < run.clock.runningSince) {
    // The device clock went back: continue from the active time already counted instead of freezing until it catches up
    current = { ...run, clock: foldClock(run.clock, now) };
  }
  const raw = rawPlanPosition(current, now);
  if (raw < plan.totalMs) return current;
  return finishAt(current, plan, plan.totalMs, now - (raw - plan.totalMs), now);
}

/**
 * Pauses a running run. With the plan, a run whose end was already reached (no tick since) is finished at the exact end
 * instead, so the pause never swallows the end time.
 */
export function pauseRun(run: HiitRun, now: number, plan?: CompiledPlan): HiitRun {
  if (run.status !== "running" || !Number.isFinite(now)) return run;
  const current = plan ? tickRun(run, plan, now) : run;
  if (current.status === "finished") return current;
  return { ...current, status: "paused", clock: pauseClock(current.clock, now), lastAliveAt: now };
}

/** Resumes a paused run. With the plan, a run paused at (or past) the end is finished at its pause instead. */
export function resumeRun(run: HiitRun, now: number, plan?: CompiledPlan): HiitRun {
  if (run.status !== "paused" || !Number.isFinite(now)) return run;
  if (plan && rawPlanPosition(run, now) >= plan.totalMs) return finishAt(run, plan, plan.totalMs, run.lastAliveAt, now);
  return { ...run, status: "running", clock: resumeClock(run.clock, now), lastAliveAt: now };
}

/**
 * Finishes the run. A running run ends now (or at the exact plan end when it was already reached); a paused run ends at
 * its pause (`lastAliveAt`), so the wait before the tap (or the dead time after a crash) is not part of the workout.
 */
export function finishRun(run: HiitRun, plan: CompiledPlan, now: number): HiitRun {
  if (run.status === "finished" || !Number.isFinite(now)) return run;
  const ticked = tickRun(run, plan, now);
  if (ticked.status === "finished") return ticked;
  const endedAt = ticked.status === "paused" ? ticked.lastAliveAt : now;
  return finishAt(ticked, plan, planPosition(ticked, plan, now), endedAt, now);
}

/**
 * Jumps to `targetPlanMs` (clamped to the plan): the open segment is closed where it was, a new one opens at the target
 * (running from now, or paused). A target at the end finishes the session; the skipped plan time is never counted.
 */
export function seekRun(run: HiitRun, plan: CompiledPlan, now: number, targetPlanMs: number): HiitRun {
  if (run.status === "finished" || !Number.isFinite(now) || !Number.isFinite(targetPlanMs)) return run;
  const ticked = tickRun(run, plan, now);
  if (ticked.status === "finished") return ticked;
  const current = planPosition(ticked, plan, now);
  const target = Math.min(plan.totalMs, Math.max(0, Math.round(targetPlanMs)));
  if (target >= plan.totalMs) return finishRun(ticked, plan, now);
  if (target === current) return ticked;
  const from = Math.min(ticked.segmentFrom, plan.totalMs);
  const running = ticked.status === "running";
  return {
    ...ticked,
    lived: current > from ? [...ticked.lived, { from, to: current }] : ticked.lived,
    segmentFrom: target,
    clock: { accumulatedMs: 0, runningSince: running ? now : null },
    // A paused run keeps its pause time (see finishRun)
    lastAliveAt: running ? now : ticked.lastAliveAt,
  };
}

/**
 * Heartbeat of a running run (every few seconds and when the page is hidden): records that the app was alive at `now`
 * and folds the clock, so a recovery never counts past this moment. No-op when not running.
 */
export function heartbeat(run: HiitRun, now: number): HiitRun {
  if (run.status !== "running" || !Number.isFinite(now)) return run;
  return { ...run, clock: foldClock(run.clock, now), lastAliveAt: now };
}

/**
 * After a reload or a killed page: a "running" run becomes "paused" at its last heartbeat (the time after it is NOT
 * counted, never invented). When the plan end was reached before that heartbeat, the run is finished at the exact end.
 * `now` is not used for the time counted (only the heartbeat is trusted); the plan defaults to the run's own settings.
 */
export function recoverRun(run: HiitRun, _now: number, plan: CompiledPlan = compilePlan(run.settings)): HiitRun {
  if (run.status !== "running") return run;
  const aliveAt = run.lastAliveAt;
  const raw = rawPlanPosition(run, aliveAt);
  if (raw >= plan.totalMs) return finishAt(run, plan, plan.totalMs, aliveAt - (raw - plan.totalMs), aliveAt);
  return { ...run, status: "paused", clock: pauseClock(run.clock, aliveAt) };
}

/** Feeling 1–5 (integer), or null to clear it; anything else clears it too. */
export function rateRun(run: HiitRun, rating: number | null): HiitRun {
  const value = isFiniteNumber(rating) && Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : null;
  return value === run.rating ? run : { ...run, rating: value };
}

const RUN_STATUSES: readonly HiitRunStatus[] = ["running", "paused", "finished"];

function sanitizeLived(value: unknown, totalMs: number): Array<{ from: number; to: number }> {
  if (!Array.isArray(value)) return [];
  const lived: Array<{ from: number; to: number }> = [];
  for (const segment of value) {
    if (lived.length >= MAX_LIVED_SEGMENTS) break;
    if (!isRecord(segment) || !isFiniteNumber(segment.from) || !isFiniteNumber(segment.to)) continue;
    const from = Math.max(0, Math.min(segment.from, totalMs));
    const to = Math.max(0, Math.min(segment.to, totalMs));
    if (to > from) lived.push({ from, to });
  }
  return lived;
}

/**
 * Validates a stored run (parsed JSON). Returns null when it cannot be used (wrong version, no id, no start time,
 * unknown status); otherwise every field is repaired: settings sanitized, segments clamped to the plan, a "running" run
 * without a clock anchor becomes paused. Never throws.
 */
export function sanitizeRun(raw: unknown): HiitRun | null {
  if (!isRecord(raw) || raw.v !== 1) return null;
  const { id, status, startedAt } = raw;
  if (!isHiitSessionId(id) || id.length > MAX_ID_LENGTH) return null;
  if (typeof status !== "string" || !(RUN_STATUSES as readonly string[]).includes(status)) return null;
  if (!isFiniteNumber(startedAt) || startedAt <= 0 || startedAt > MAX_DATE_MS) return null;

  const settings = sanitizeSettings(raw.settings);
  const plan = compilePlan(settings);
  const clockRaw = isRecord(raw.clock) ? raw.clock : {};
  const accumulatedMs = isFiniteNumber(clockRaw.accumulatedMs) && clockRaw.accumulatedMs > 0 ? clockRaw.accumulatedMs : 0;
  const runningSince = isFiniteNumber(clockRaw.runningSince) ? clockRaw.runningSince : null;
  // Not raised to startedAt: after a clock set back it can be earlier, and raising it would count time never lived
  const lastAliveAt = isFiniteNumber(raw.lastAliveAt) ? raw.lastAliveAt : startedAt;

  let runStatus = status as HiitRunStatus;
  if (runStatus === "running" && runningSince === null) runStatus = "paused";
  const endedAt =
    runStatus !== "finished"
      ? null
      : isFiniteNumber(raw.endedAt) && raw.endedAt >= startedAt && raw.endedAt <= MAX_DATE_MS
        ? raw.endedAt
        : Math.max(startedAt, Math.min(lastAliveAt, MAX_DATE_MS));
  const segmentFrom = isFiniteNumber(raw.segmentFrom) ? Math.max(0, Math.min(raw.segmentFrom, plan.totalMs)) : 0;
  const rating = raw.rating;

  return {
    v: 1,
    id,
    settings,
    catalog: snapshotCatalog(raw.catalog, settings.moves),
    status: runStatus,
    startedAt,
    endedAt,
    lived: sanitizeLived(raw.lived, plan.totalMs),
    segmentFrom,
    clock: runStatus === "finished" ? PAUSED_CLOCK : { accumulatedMs, runningSince: runStatus === "running" ? runningSince : null },
    lastAliveAt,
    rating: isFiniteNumber(rating) && Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : null,
  };
}
