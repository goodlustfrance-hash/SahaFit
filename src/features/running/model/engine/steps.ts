/**
 * Step count from the cumulative counter samples of the StepProvider (records kind "steps").
 *
 * - Only samples received while recording count. The difference with the previous sample is added when the total
 *   did not decrease; a baseline sample (provider (re)started) or a decrease only resets the reference.
 * - Start, restore, a manual pause and the finish drop the reference, so steps taken while paused are never counted:
 *   the first sample after a resume becomes the new reference. An automatic pause drops it too, except the native
 *   source's when no fresh total closed the stretch before the stop (carry, below).
 * - Automatic restart: the run restarts at `data.since` of the auto_resume, before its event. The samples received
 *   while paused are kept (not counted); the last one taken at or before `since` becomes the reference, so the steps
 *   of the departure (between `since` and the event) are counted like its distance. Without such a sample (the
 *   service writes none while paused) the first sample after the event is the reference, as after a manual resume (a
 *   carried reference: see Carry).
 * - Carry (native source, run-engine-5): an automatic pause whose reference is older than its `since` ends a stretch
 *   no fresh total closed (page hidden, or total lagging: the tracker writes none), and the pedometer counted it. The
 *   reference is kept across the pause, whose window (from its `since` to that of the restart) is remembered: the next
 *   counted sample closes the whole stretch, its covered time the interval minus its overlap with the remembered
 *   pauses (several may come before a fresh total), all its steps counted up to MAX_CARRIED_CADENCE_SPM over that
 *   time. An automatic pause means the GPS saw no movement, not that no step was taken: steps taken on the spot during
 *   the pause are counted with the walk up to that cadence; beyond it the stretch is neither counted nor covered (its
 *   steps were taken during the pause: a shop, the house before the finish), as before. At the restart, the last
 *   sample received while paused at or before `since`, with a total not below the reference, closes the stretch and
 *   becomes the reference; without one the carried reference stays. Beyond MAX_CARRIED_PAUSE_MS of paused time in the
 *   stretch, the restart gives the carry up and applies the rule above. A finish during a carried pause closes the
 *   stretch with the last sample received while paused (the open pause running up to it, within the same bounds),
 *   then drops the reference. A pause made manual, a manual resume, a restore and a baseline received while paused end
 *   the carry (the reference is dropped, as before). A reference at or after `since` (the tracker closed the stretch
 *   with a fresh total) is dropped as before.
 * - One source per run: the first one seen while recording ("native" or "motion"); samples of another source are
 *   ignored.
 * - Covered time: sum of the intervals between two counted samples that are at most 3 × STEP_SAMPLE_MS apart. The
 *   cadence uses only the steps of those intervals, so a long interval without samples cannot inflate it.
 * - A native source (the phone's pedometer) counts on its own while the page receives nothing (screen locked, app in
 *   the background): the steps it reports at the return were taken since its previous sample, so any interval
 *   between two of its counted samples is covered, however long (run-engine-4), but its overlap with the pauses
 *   (run-engine-5): a carried stretch, and an interval from a reference dated inside a pause (a paused sample picked
 *   at a restart, or a sample written after it but dated at an event before its `since`), cover only active time, and
 *   are neither counted nor covered above MAX_CARRIED_CADENCE_SPM over it. The samples written between the `since` of
 *   an automatic pause and its event (the decision delay) closed their intervals before the pause was known: those
 *   stay covered, as before. The motion estimate keeps the bound (its events stop with the screen, a long interval is
 *   a silence) and none of the run-engine-5 rules: its numbers are those of run-engine-3.
 */
import { STEP_SAMPLE_MS } from "../config";

import type { PauseKind, RunStepRecord, StepSource } from "../types";

export interface StepTotals {
  source: StepSource | null;
  count: number;
  coveredMs: number;
  coveredSteps: number;
}

export interface StepCounter {
  /** A sample, its `at` already on the engine time base. */
  sample(record: RunStepRecord, recording: boolean): void;
  /** Forget the reference sample (start, restore, an automatic pause made manual). */
  breakReference(): void;
  /** A pause from `since` (manual: its tap; automatic: data.since): the reference is dropped, or carried (native). */
  pauseAt(since: number, kind: PauseKind): void;
  /**
   * End of the pause at `since` (manual resume: its tap, a carried reference is dropped; automatic restart:
   * data.since, a sample received while paused closes a carried stretch or becomes the reference).
   */
  resumeAt(since: number, kind: PauseKind): void;
  /** Finish at `at`: a stretch carried across the current automatic pause is closed, then the reference is dropped. */
  finishAt(at: number): void;
  totals(): StepTotals;
}

const MAX_SAMPLE_INTERVAL_MS = 3 * STEP_SAMPLE_MS;
/** Samples kept while paused (the latest ones are enough to find the one before an automatic restart). */
const MAX_PAUSED_SAMPLES = 50;
/**
 * Paused time a stretch carried across automatic pauses may span (native source). Beyond it the carry is given up at
 * the restart (or the finish), as before run-engine-5: a long stop may hide many steps taken in place.
 */
export const MAX_CARRIED_PAUSE_MS = 10 * 60_000;
/**
 * Highest cadence a stretch spanning a pause may show over its active time (native source); above it, its steps were
 * taken on the spot during the pause (a shop, the house before the finish): the stretch is not counted, as before
 * run-engine-5.
 */
export const MAX_CARRIED_CADENCE_SPM = 250;

interface Sample {
  total: number;
  at: number;
}

/** A pause of the run; `to` null while it lasts. */
interface PauseWindow {
  from: number;
  to: number | null;
}

export function createStepCounter(): StepCounter {
  let source: StepSource | null = null;
  let reference: Sample | null = null;
  let paused: Sample[] = [];
  /** The pauses an interval from the reference may overlap: those that end after it, the current one included. */
  let pauses: PauseWindow[] = [];
  let count = 0;
  let coveredMs = 0;
  let coveredSteps = 0;

  const usable = (record: RunStepRecord) =>
    Number.isFinite(record.total) && record.total >= 0 && Number.isFinite(record.at) && (record.source === "native" || record.source === "motion");

  /** Paused time between `from` and `to` (the current pause runs up to `to`). */
  const pausedWithin = (from: number, to: number) => {
    let total = 0;
    for (const pause of pauses) total += Math.max(0, Math.min(to, pause.to ?? to) - Math.max(from, pause.from));
    return total;
  };

  /** `next` is the reference: a pause that ended at or before it can no longer overlap an interval. */
  const setReference = (next: Sample) => {
    reference = next;
    pauses = pauses.filter((pause) => pause.to === null || pause.to > next.at);
  };

  /** Counts the stretch from `from` (the reference) to `next`, which becomes the reference. */
  const close = (from: Sample, next: Sample) => {
    const steps = next.total - from.total;
    const interval = next.at - from.at;
    // The pedometer's interval is covered but its paused time; the motion estimate's never spans a pause
    const pausedMs = source === "native" ? pausedWithin(from.at, next.at) : 0;
    const covered = interval - pausedMs;
    // Spanning a pause, more steps than its active time can hold: taken on the spot during the pause, not counted
    if (pausedMs > 0 && steps > (Math.max(0, covered) / 60_000) * MAX_CARRIED_CADENCE_SPM) {
      setReference(next);
      return;
    }
    count += steps;
    if (covered > 0 && (source === "native" || interval <= MAX_SAMPLE_INTERVAL_MS)) {
      coveredMs += covered;
      coveredSteps += steps;
    }
    setReference(next);
  };

  /** The latest sample received while paused at or before `at` whose total is not below `floor`. */
  const lastPaused = (at: number, floor: number) => {
    let best: Sample | null = null;
    for (const sample of paused) if (sample.at <= at && sample.total >= floor && (!best || sample.at >= best.at)) best = sample;
    return best;
  };

  /** A reference carried up to `at` within the bound of its paused time. */
  const carriable = (carried: Sample, at: number) => pausedWithin(carried.at, at) <= MAX_CARRIED_PAUSE_MS;

  return {
    sample(record, recording) {
      if (!usable(record)) return;
      if (!recording) {
        // Kept for an automatic restart dated in the past or to close a carried stretch; a baseline makes the earlier
        // totals incomparable, the carried reference's included
        if (source !== null && record.source !== source) return;
        if (record.baseline) {
          paused = [];
          reference = null;
        }
        paused.push({ total: record.total, at: record.at });
        if (paused.length > MAX_PAUSED_SAMPLES) paused.shift();
        return;
      }
      if (source === null) source = record.source;
      if (record.source !== source) return;
      const next = { total: record.total, at: record.at };
      if (record.baseline || reference === null || record.total < reference.total) {
        setReference(next);
        return;
      }
      close(reference, next);
    },
    breakReference() {
      reference = null;
      paused = [];
    },
    pauseAt(since, kind) {
      // The pedometer's stretch before the stop was not closed by a fresh total: it is carried across the pause
      const carry = kind === "auto" && source === "native" && reference !== null && reference.at < since;
      if (!carry) reference = null;
      paused = [];
      pauses.push({ from: since, to: null });
    },
    resumeAt(since, kind) {
      const current = pauses[pauses.length - 1];
      if (current && current.to === null) current.to = Math.max(since, current.from);
      const carried = reference;
      if (kind === "manual") {
        // Only an automatic restart carries on: a resume touched drops the reference, as the pause used to
        reference = null;
        return;
      }
      if (carried !== null && carriable(carried, since)) {
        // A sample received while paused closes the carried stretch; without one the reference stays
        const closing = lastPaused(since, carried.total);
        if (closing) close(carried, closing);
      } else {
        const best = lastPaused(since, Number.NEGATIVE_INFINITY);
        if (best) setReference(best);
        else reference = null;
      }
      paused = [];
    },
    finishAt(at) {
      const current = pauses[pauses.length - 1];
      // Only a carried reference outlives a pause: the last sample received while paused closes its stretch
      if (reference !== null && current && current.to === null) {
        const closing = lastPaused(at, reference.total);
        if (closing && carriable(reference, closing.at)) close(reference, closing);
      }
      reference = null;
      paused = [];
    },
    totals: () => ({ source, count, coveredMs, coveredSteps }),
  };
}
