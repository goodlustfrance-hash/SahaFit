import { estimateHeartRate, isFingerOnLens } from "./pulse-signal";

import type { PulseSample } from "./pulse-signal";

/**
 * One measurement with the camera: the finger on the lens, a few seconds for the camera to settle, then 20 seconds of
 * signal. A heart rate is estimated every second on the last 8 seconds; the result is the median of the clear ones,
 * when they agree.
 * Lifting the finger starts again.
 */
export const PULSE_MEASUREMENT = {
  settleMs: 2000,
  durationMs: 20000,
  windowMs: 8000,
  stepMs: 1000,
  /** Autocorrelation under which an estimate is not kept (movement, finger pressing too hard); noise stays near 0.3. */
  minConfidence: 0.5,
  /** Clear estimates, agreeing within 7 % (at least 5 bpm), needed for a result; and most of them must agree. */
  minEstimates: 6,
  minAgreeing: 0.6,
  /** How long the finger may slip off the lens before the measurement starts again. */
  graceMs: 600,
} as const;

export type PulsePhase = "no_finger" | "settling" | "measuring" | "done" | "failed";

export interface PulseProgress {
  phase: PulsePhase;
  /** 0 to 1, over the measuring time. */
  progress: number;
  /** Latest clear estimate, rounded (null before the first one). */
  liveBpm: number | null;
  /** The result, when phase is "done". */
  bpm: number | null;
}

const median = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

/** The median of the estimates close to their median, or null when too few agree (movement, a pulse lost on the way). */
export function agreedBpm(estimates: readonly number[], config: Pick<typeof PULSE_MEASUREMENT, "minEstimates" | "minAgreeing"> = PULSE_MEASUREMENT) {
  if (estimates.length < config.minEstimates) return null;
  const middle = median(estimates);
  const agreeing = estimates.filter((bpm) => Math.abs(bpm - middle) <= Math.max(5, middle * 0.07));
  if (agreeing.length < config.minEstimates || agreeing.length < estimates.length * config.minAgreeing) return null;
  return Math.round(median(agreeing));
}

export function createPulseMeasurement(config: typeof PULSE_MEASUREMENT = PULSE_MEASUREMENT) {
  let contactSince: number | null = null;
  let lostSince: number | null = null;
  let lastEstimateAt = 0;
  let estimates: number[] = [];
  let liveBpm: number | null = null;
  let finished: PulseProgress | null = null;

  const restart = () => {
    contactSince = null;
    lostSince = null;
    lastEstimateAt = 0;
    estimates = [];
    liveBpm = null;
  };

  return {
    reset() {
      restart();
      finished = null;
    },

    /** The samples captured so far (the latest last); returns where the measurement is. */
    update(samples: readonly PulseSample[]): PulseProgress {
      if (finished) return finished;
      const latest = samples[samples.length - 1];
      if (!latest) return { phase: "no_finger", progress: 0, liveBpm: null, bpm: null };

      if (!isFingerOnLens(latest)) {
        lostSince ??= latest.t;
        if (contactSince === null || latest.t - lostSince > config.graceMs) {
          restart();
          return { phase: "no_finger", progress: 0, liveBpm: null, bpm: null };
        }
      } else {
        lostSince = null;
        contactSince ??= latest.t;
      }

      const start = contactSince! + config.settleMs;
      if (latest.t < start) return { phase: "settling", progress: 0, liveBpm: null, bpm: null };

      const elapsed = latest.t - start;
      if (latest.t - lastEstimateAt >= config.stepMs) {
        lastEstimateAt = latest.t;
        const from = Math.max(start, latest.t - config.windowMs);
        const estimate = estimateHeartRate(samples.filter((sample) => sample.t >= from));
        if (estimate && estimate.confidence >= config.minConfidence) {
          estimates.push(estimate.bpm);
          liveBpm = Math.round(estimate.bpm);
        }
      }

      if (elapsed >= config.durationMs) {
        const bpm = agreedBpm(estimates, config);
        finished = bpm === null ? { phase: "failed", progress: 1, liveBpm, bpm: null } : { phase: "done", progress: 1, liveBpm, bpm };
        return finished;
      }
      return { phase: "measuring", progress: elapsed / config.durationMs, liveBpm, bpm: null };
    },
  };
}
