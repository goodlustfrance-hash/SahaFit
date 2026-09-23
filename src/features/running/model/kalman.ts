/**
 * Constant-velocity Kalman filter for GPS positions, in local metres (see geo.ts toLocal).
 *
 * Each axis (x east, y north) is an independent filter with state [position, velocity] and a 2x2 covariance:
 * - prediction over dt seconds with the white-acceleration model: F = [[1, dt], [0, 1]],
 *   Q = q² [[dt⁴/4, dt³/2], [dt³/2, dt²]], q = accelerationNoise (m/s²);
 * - correction with the measured position, R = accuracy² (accuracy null → defaultAccuracyM, floored at 1 m so that
 *   a reported accuracy of 0 cannot make the gain singular; the engine already floors it at 3 m, see fix-input.ts).
 * - initialization: reset() knows the position only; the velocity starts at 0 with a wide prior (standard deviation
 *   initialSpeedStdMps, a runner's maximum speed), and every later measurement is a normal predict + correct. The
 *   weight of the second measurement therefore depends on its accuracy: a clean second fix is followed almost at
 *   once (gain about 0.87 at 1 Hz and 5 m), while a coarse one (50 m) barely moves the estimate. Adopting the second
 *   measurement as the position whatever its accuracy (two-point initialization) turned one coarse fix at the start
 *   of a segment into tens of metres of counted distance.
 * A time step dt ≤ 0 skips the prediction and only applies the correction. Non finite inputs are ignored.
 * rtsSmooth() runs the Rauch-Tung-Striebel backward pass over a window of posterior states: each position then uses
 * the fixes after it too, which removes the lag of the forward filter in turns (the forward estimate is pulled to
 * the outside of every bend by about a × dt² × (1 − α) / β, 0.8 m on a 400 m track bend at 3.5 m/s).
 *
 * The filter does not know about segments: the engine calls reset() at the first fix of each segment.
 */

export interface KalmanOptions {
  /** Process noise as an acceleration (m/s²). Larger follows turns and accelerations faster, smaller smooths more. */
  accelerationNoise: number;
  /** Accuracy used when a fix does not report one (m). */
  defaultAccuracyM: number;
  /** Standard deviation of the velocity prior at reset (m/s). Default 12 (maximum running speed). */
  initialSpeedStdMps?: number;
}

export interface KalmanEstimate {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** Posterior state of one axis: position, velocity and their covariance. */
export interface KalmanAxisState {
  pos: number;
  vel: number;
  p00: number;
  p01: number;
  p11: number;
}

/** Posterior state of both axes after the measurement at time t (ms). */
export interface KalmanState {
  t: number;
  x: KalmanAxisState;
  y: KalmanAxisState;
}

export interface KalmanFilter2D {
  /** Starts again from this measurement, with a zero velocity and a wide velocity prior. */
  reset(x: number, y: number, t: number, accuracy: number | null): KalmanEstimate;
  /** Predicts to `t` (ms) and corrects with the measurement. Acts as reset() when the filter is empty. */
  update(x: number, y: number, t: number, accuracy: number | null): KalmanEstimate;
  /** Current estimate, null before the first measurement. */
  estimate(): KalmanEstimate | null;
  /** Copy of the current posterior state (for rtsSmooth), null before the first measurement. */
  state(): KalmanState | null;
  /**
   * Re-centres the plane: new x = (x - dx) × xScale, new y = y - dy (velocity and covariance of x scaled too).
   * Used when the engine moves the projection origin; the represented positions do not change.
   */
  shiftOrigin(dx: number, dy: number, xScale: number): void;
}

type Axis = KalmanAxisState;

/** A reported accuracy of 0 m would make R = 0; no GPS is better than this. */
const MIN_ACCURACY_M = 1;
const DEFAULT_INITIAL_SPEED_STD_MPS = 12;

const isFiniteNumber = (value: number) => Number.isFinite(value);

export function createKalmanFilter(options: KalmanOptions): KalmanFilter2D {
  const q = Math.max(0, options.accelerationNoise);
  const q2 = q * q;
  const speedStd = options.initialSpeedStdMps ?? DEFAULT_INITIAL_SPEED_STD_MPS;
  const speedVariance = Number.isFinite(speedStd) && speedStd > 0 ? speedStd * speedStd : DEFAULT_INITIAL_SPEED_STD_MPS ** 2;

  let ax: Axis | null = null;
  let ay: Axis | null = null;
  let lastT = 0;

  const variance = (accuracy: number | null) => {
    const value = accuracy !== null && Number.isFinite(accuracy) ? accuracy : options.defaultAccuracyM;
    const bounded = Math.max(MIN_ACCURACY_M, value);
    return bounded * bounded;
  };

  const newAxis = (pos: number, r: number): Axis => ({ pos, vel: 0, p00: r, p01: 0, p11: speedVariance });

  const predict = (axis: Axis, dt: number) => {
    const dt2 = dt * dt;
    axis.pos += axis.vel * dt;
    axis.p00 += 2 * dt * axis.p01 + dt2 * axis.p11 + (q2 * dt2 * dt2) / 4;
    axis.p01 += dt * axis.p11 + (q2 * dt2 * dt) / 2;
    axis.p11 += q2 * dt2;
  };

  const correct = (axis: Axis, z: number, r: number) => {
    const s = axis.p00 + r;
    const k0 = axis.p00 / s;
    const k1 = axis.p01 / s;
    const innovation = z - axis.pos;
    axis.pos += k0 * innovation;
    axis.vel += k1 * innovation;
    const p00 = axis.p00;
    const p01 = axis.p01;
    axis.p00 = Math.max(0, (1 - k0) * p00);
    axis.p01 = (1 - k0) * p01;
    axis.p11 = Math.max(0, axis.p11 - k1 * p01);
  };

  const snapshot = (): KalmanEstimate | null => (ax && ay ? { x: ax.pos, y: ay.pos, vx: ax.vel, vy: ay.vel } : null);

  const reset = (x: number, y: number, t: number, accuracy: number | null): KalmanEstimate => {
    const r = variance(accuracy);
    ax = newAxis(x, r);
    ay = newAxis(y, r);
    lastT = t;
    return { x, y, vx: 0, vy: 0 };
  };

  return {
    reset,
    update(x, y, t, accuracy) {
      if (!isFiniteNumber(x) || !isFiniteNumber(y) || !isFiniteNumber(t)) {
        return snapshot() ?? { x: 0, y: 0, vx: 0, vy: 0 };
      }
      if (!ax || !ay) return reset(x, y, t, accuracy);
      const dt = (t - lastT) / 1000;
      const r = variance(accuracy);
      if (dt > 0) {
        predict(ax, dt);
        predict(ay, dt);
        lastT = t;
      }
      correct(ax, x, r);
      correct(ay, y, r);
      return { x: ax.pos, y: ay.pos, vx: ax.vel, vy: ay.vel };
    },
    estimate: snapshot,
    state: () => (ax && ay ? { t: lastT, x: { ...ax }, y: { ...ay } } : null),
    shiftOrigin(dx, dy, xScale) {
      if (!ax || !ay) return;
      const k = Number.isFinite(xScale) && xScale > 0 ? xScale : 1;
      ax.pos = (ax.pos - dx) * k;
      ax.vel *= k;
      ax.p00 *= k * k;
      ax.p01 *= k * k;
      ax.p11 *= k * k;
      ay.pos -= dy;
    },
  };
}

/** Moves a posterior state into a re-centred plane, like KalmanFilter2D.shiftOrigin. */
export function shiftState(state: KalmanState, dx: number, dy: number, xScale: number): void {
  const k = Number.isFinite(xScale) && xScale > 0 ? xScale : 1;
  state.x.pos = (state.x.pos - dx) * k;
  state.x.vel *= k;
  state.x.p00 *= k * k;
  state.x.p01 *= k * k;
  state.x.p11 *= k * k;
  state.y.pos -= dy;
}

const smoothAxis = (states: readonly KalmanState[], axis: "x" | "y", q2: number): number[] => {
  const n = states.length;
  const pos = new Array<number>(n);
  const vel = new Array<number>(n);
  pos[n - 1] = states[n - 1][axis].pos;
  vel[n - 1] = states[n - 1][axis].vel;
  for (let k = n - 2; k >= 0; k--) {
    const f = states[k][axis];
    const dt = (states[k + 1].t - states[k].t) / 1000;
    if (!(dt > 0)) {
      // Same instant: the next state is a correction of this one
      pos[k] = pos[k + 1];
      vel[k] = vel[k + 1];
      continue;
    }
    const dt2 = dt * dt;
    const pp00 = f.p00 + 2 * dt * f.p01 + dt2 * f.p11 + (q2 * dt2 * dt2) / 4;
    const pp01 = f.p01 + dt * f.p11 + (q2 * dt2 * dt) / 2;
    const pp11 = f.p11 + q2 * dt2;
    const det = pp00 * pp11 - pp01 * pp01;
    if (!(det > 0)) {
      pos[k] = f.pos;
      vel[k] = f.vel;
      continue;
    }
    // Gain G = P F' Pp^-1 with P F' = [[p00 + dt p01, p01], [p01 + dt p11, p11]]
    const a = f.p00 + dt * f.p01;
    const b = f.p01;
    const c = f.p01 + dt * f.p11;
    const d = f.p11;
    const g00 = (a * pp11 - b * pp01) / det;
    const g01 = (b * pp00 - a * pp01) / det;
    const g10 = (c * pp11 - d * pp01) / det;
    const g11 = (d * pp00 - c * pp01) / det;
    const ep = pos[k + 1] - (f.pos + dt * f.vel);
    const ev = vel[k + 1] - f.vel;
    pos[k] = f.pos + g00 * ep + g01 * ev;
    vel[k] = f.vel + g10 * ep + g11 * ev;
  }
  return pos;
};

/**
 * Rauch-Tung-Striebel smoothing of a window of consecutive posterior states (same filter, same plane): returns the
 * smoothed positions. The last state is returned as it is (nothing after it is known).
 */
export function rtsSmooth(states: readonly KalmanState[], accelerationNoise: number): Array<{ x: number; y: number }> {
  if (states.length === 0) return [];
  const q = Math.max(0, accelerationNoise);
  const xs = smoothAxis(states, "x", q * q);
  const ys = smoothAxis(states, "y", q * q);
  return xs.map((x, index) => ({ x, y: ys[index] }));
}
