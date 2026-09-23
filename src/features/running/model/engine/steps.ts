/**
 * Step count from the cumulative counter samples of the StepProvider (records kind "steps").
 *
 * - Only samples received while recording count. The difference with the previous sample is added when the total
 *   did not decrease; a baseline sample (provider (re)started) or a decrease only resets the reference.
 * - The reference is dropped at every pause, restore and finish, so steps taken while paused are never counted: the
 *   first sample after a resume becomes the new reference.
 * - One source per run: the first one seen while recording ("native" or "motion"); samples of another source are
 *   ignored.
 * - Covered time: sum of the intervals between two counted samples that are at most 3 × STEP_SAMPLE_MS apart. The
 *   cadence uses only the steps of those intervals, so a long interval without samples cannot inflate it.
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
  sample(record: RunStepRecord, recording: boolean): void;
  /** Forget the reference sample (pause, restore, finish). */
  breakReference(): void;
  totals(): StepTotals;
}

const MAX_SAMPLE_INTERVAL_MS = 3 * STEP_SAMPLE_MS;

export function createStepCounter(): StepCounter {
  let source: StepSource | null = null;
  let reference: { total: number; at: number } | null = null;
  let count = 0;
  let coveredMs = 0;
  let coveredSteps = 0;

  return {
    sample(record, recording) {
      if (!recording) return;
      if (!Number.isFinite(record.total) || record.total < 0 || !Number.isFinite(record.at)) return;
      if (record.source !== "native" && record.source !== "motion") return;
      if (source === null) source = record.source;
      if (record.source !== source) return;
      if (record.baseline || reference === null || record.total < reference.total) {
        reference = { total: record.total, at: record.at };
        return;
      }
      const steps = record.total - reference.total;
      const interval = record.at - reference.at;
      count += steps;
      if (interval > 0 && interval <= MAX_SAMPLE_INTERVAL_MS) {
        coveredMs += interval;
        coveredSteps += steps;
      }
      reference = { total: record.total, at: record.at };
    },
    breakReference() {
      reference = null;
    },
    totals: () => ({ source, count, coveredMs, coveredSteps }),
  };
}
