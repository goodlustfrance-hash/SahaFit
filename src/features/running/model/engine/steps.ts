/**
 * Step count from the cumulative counter samples of the StepProvider (records kind "steps").
 *
 * - Only samples received while recording count. The difference with the previous sample is added when the total
 *   did not decrease; a baseline sample (provider (re)started) or a decrease only resets the reference.
 * - The reference is dropped at every pause, restore and finish, so steps taken while paused are never counted: the
 *   first sample after a resume becomes the new reference.
 * - Automatic restart: the run restarts at `data.since` of the auto_resume, before its event. The samples received
 *   while paused are kept (not counted); the last one taken at or before `since` becomes the reference, so the steps
 *   of the departure (between `since` and the event) are counted like its distance. Without such a sample (the
 *   service writes none while paused) the first sample after the event is the reference, as after a manual resume.
 * - One source per run: the first one seen while recording ("native" or "motion"); samples of another source are
 *   ignored.
 * - Covered time: sum of the intervals between two counted samples that are at most 3 × STEP_SAMPLE_MS apart. The
 *   cadence uses only the steps of those intervals, so a long interval without samples cannot inflate it.
 * - A native source (the phone's pedometer) counts on its own while the page receives nothing (screen locked, app in
 *   the background): the steps it reports at the return were taken since its previous sample, so any interval
 *   between two of its counted samples is covered, however long (run-engine-4). No interval ever spans a pause, a
 *   restore or the finish: they drop the reference. The motion estimate keeps the bound (its events stop with the
 *   screen, a long interval is a silence).
 */
import { STEP_SAMPLE_MS } from "../config";

import type { RunStepRecord, StepSource } from "../types";

export interface StepTotals {
  source: StepSource | null;
  count: number;
  coveredMs: number;
  coveredSteps: number;
}

export interface StepCounter {
  /** A sample, its `at` already on the engine time base. */
  sample(record: RunStepRecord, recording: boolean): void;
  /** Forget the reference sample (pause, restore, finish). */
  breakReference(): void;
  /** Automatic restart dated `since`: the last sample received while paused at or before it becomes the reference. */
  resumeAt(since: number): void;
  totals(): StepTotals;
}

const MAX_SAMPLE_INTERVAL_MS = 3 * STEP_SAMPLE_MS;
/** Samples kept while paused (the latest ones are enough to find the one before an automatic restart). */
const MAX_PAUSED_SAMPLES = 50;

interface Sample {
  total: number;
  at: number;
}

export function createStepCounter(): StepCounter {
  let source: StepSource | null = null;
  let reference: Sample | null = null;
  let paused: Sample[] = [];
  let count = 0;
  let coveredMs = 0;
  let coveredSteps = 0;

  const usable = (record: RunStepRecord) =>
    Number.isFinite(record.total) && record.total >= 0 && Number.isFinite(record.at) && (record.source === "native" || record.source === "motion");

  return {
    sample(record, recording) {
      if (!usable(record)) return;
      if (!recording) {
        // Kept for an automatic restart dated in the past; a baseline makes the earlier totals incomparable
        if (source !== null && record.source !== source) return;
        if (record.baseline) paused = [];
        paused.push({ total: record.total, at: record.at });
        if (paused.length > MAX_PAUSED_SAMPLES) paused.shift();
        return;
      }
      if (source === null) source = record.source;
      if (record.source !== source) return;
      if (record.baseline || reference === null || record.total < reference.total) {
        reference = { total: record.total, at: record.at };
        return;
      }
      const steps = record.total - reference.total;
      const interval = record.at - reference.at;
      count += steps;
      if (interval > 0 && (source === "native" || interval <= MAX_SAMPLE_INTERVAL_MS)) {
        coveredMs += interval;
        coveredSteps += steps;
      }
      reference = { total: record.total, at: record.at };
    },
    breakReference() {
      reference = null;
      paused = [];
    },
    resumeAt(since) {
      let best: Sample | null = null;
      for (const sample of paused) if (sample.at <= since && (!best || sample.at >= best.at)) best = sample;
      reference = best;
      paused = [];
    },
    totals: () => ({ source, count, coveredMs, coveredSteps }),
  };
}
