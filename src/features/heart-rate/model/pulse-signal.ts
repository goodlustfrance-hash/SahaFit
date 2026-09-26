/**
 * Heart rate from a fingertip on the camera (photoplethysmography): the flash lights the finger, each heartbeat pushes
 * blood into it and the red of the image darkens a little. From the mean red of each frame, the pulse is the period of
 * that signal, found by autocorrelation. Pure functions, no browser API (see pulse-camera.ts for the capture).
 */

/** One frame: its time (ms) and the mean red, green and blue (0-255) of the centre of the image. */
export interface PulseSample {
  t: number;
  red: number;
  green: number;
  blue: number;
}

export interface HeartRateEstimate {
  bpm: number;
  /** 0 to 1: how periodic the signal is (its autocorrelation at the pulse period); a noisy signal is below ~0.4. */
  confidence: number;
}

export const PULSE_LIMITS = { minBpm: 40, maxBpm: 200 } as const;

/** Rate the signal is resampled at: the frames do not come at exact intervals, and twice the camera's rate gives a finer
 * grid to find the period on. */
const RATE_HZ = 60;
/** Moving average removed from the signal (slow changes: pressure of the finger, exposure, breathing). */
const BASELINE_SECONDS = 1.5;
/** Moving average smoothing the signal (camera noise). */
const SMOOTHING_SAMPLES = 5;
const MIN_SECONDS = 4;

/**
 * Whether a fingertip covers the lens: the image is then red (the light goes through the finger), where an uncovered
 * lens sees a scene of every colour.
 */
export function isFingerOnLens({ red, green, blue }: Pick<PulseSample, "red" | "green" | "blue">): boolean {
  return red >= 40 && red >= green * 1.5 && red >= blue * 1.5;
}

/** Values at a fixed rate, by linear interpolation between the frames. */
export function resample(samples: readonly PulseSample[], rateHz = RATE_HZ): number[] {
  if (samples.length < 2) return [];
  const step = 1000 / rateHz;
  const start = samples[0].t;
  const end = samples[samples.length - 1].t;
  const values: number[] = [];
  let index = 0;
  for (let time = start; time <= end; time += step) {
    while (index < samples.length - 2 && samples[index + 1].t < time) index++;
    const a = samples[index];
    const b = samples[index + 1];
    const span = b.t - a.t;
    values.push(span > 0 ? a.red + ((b.red - a.red) * (time - a.t)) / span : a.red);
  }
  return values;
}

/** Centred moving average (shorter at the edges). */
export function movingAverage(values: readonly number[], width: number): number[] {
  const half = Math.floor(width / 2);
  const prefix = [0];
  for (const value of values) prefix.push(prefix[prefix.length - 1] + value);
  return values.map((_, index) => {
    const from = Math.max(0, index - half);
    const to = Math.min(values.length, index + half + 1);
    return (prefix[to] - prefix[from]) / (to - from);
  });
}

/** The pulse wave alone: without its slow drift, smoothed. */
export function pulseWave(samples: readonly PulseSample[], rateHz = RATE_HZ): number[] {
  const values = resample(samples, rateHz);
  const baseline = movingAverage(values, Math.round(rateHz * BASELINE_SECONDS));
  return movingAverage(
    values.map((value, index) => value - baseline[index]),
    SMOOTHING_SAMPLES,
  );
}

/** Heart rate of the samples (at least 4 seconds of them), or null when the signal has no pulse in 40-200 bpm. */
export function estimateHeartRate(samples: readonly PulseSample[], rateHz = RATE_HZ): HeartRateEstimate | null {
  if (samples.length < 2 || samples[samples.length - 1].t - samples[0].t < MIN_SECONDS * 1000) return null;
  const wave = pulseWave(samples, rateHz);
  const energy = wave.reduce((sum, value) => sum + value * value, 0);
  // A flat signal (lens covered but the image saturated, or nothing moving): no pulse to read
  if (energy / wave.length < 1e-6) return null;

  const minLag = Math.floor((rateHz * 60) / PULSE_LIMITS.maxBpm);
  const maxLag = Math.min(Math.ceil((rateHz * 60) / PULSE_LIMITS.minBpm), Math.floor(wave.length / 2));
  if (maxLag <= minLag) return null;
  // Correlation per overlapping pair, relative to the signal's power (1 for a perfect period)
  const power = energy / wave.length;
  const correlation = (lag: number) => {
    let sum = 0;
    for (let index = 0; index + lag < wave.length; index++) sum += wave[index] * wave[index + lag];
    return sum / (wave.length - lag) / power;
  };
  const values = new Map<number, number>();
  for (let lag = minLag - 1; lag <= maxLag + 1; lag++) values.set(lag, correlation(lag));

  const peaks: number[] = [];
  for (let lag = minLag; lag <= maxLag; lag++) {
    const value = values.get(lag)!;
    if (value > values.get(lag - 1)! && value >= values.get(lag + 1)!) peaks.push(lag);
  }
  if (peaks.length === 0) return null;
  // The period is the shortest lag among the highest peaks (its multiples correlate about as well)
  const highest = Math.max(...peaks.map((lag) => values.get(lag)!));
  const best = peaks.find((lag) => values.get(lag)! >= highest * 0.85)!;

  // Between two frames: vertex of the parabola through the peak and its neighbours
  const [before, peak, after] = [values.get(best - 1)!, values.get(best)!, values.get(best + 1)!];
  const curvature = before - 2 * peak + after;
  const offset = curvature < 0 ? (0.5 * (before - after)) / curvature : 0;
  const bpm = (rateHz * 60) / (best + offset);
  if (bpm < PULSE_LIMITS.minBpm || bpm > PULSE_LIMITS.maxBpm) return null;
  return { bpm, confidence: Math.max(0, Math.min(1, peak)) };
}
