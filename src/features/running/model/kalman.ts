/**
 * Constant-velocity Kalman filter for GPS positions, in local metres (see geo.ts toLocal).
 *
 * Each axis (x east, y north) is an independent filter with state [position, velocity] and a 2x2 covariance:
 * - prediction over dt seconds with the white-acceleration model: F = [[1, dt], [0, 1]],
 *   Q = q² [[dt⁴/4, dt³/2], [dt³/2, dt²]], q = accelerationNoise (m/s²);
 * - correction with the measured position, R = accuracy² (accuracy null → defaultAccuracyM, floored at 1 m so that
 *   a reported accuracy of 0 cannot make the gain singular).
 * - two-point initialization: reset() knows the position only; the second measurement sets the velocity to the
 *   difference of the two positions over dt, with the matching covariance (P = [[R2, R2/dt], [R2/dt, (R1+R2)/dt²]]).
 *   Starting from a zero velocity instead would make the smoothed track lag behind the runner and then catch up,
 *   which distorts the first seconds of every segment (lap times, best efforts).
 * A time step dt ≤ 0 skips the prediction and only applies the correction. Non finite inputs are ignored.
 *
 * The filter does not know about segments: the engine calls reset() at the first fix of each segment.
 */

export interface KalmanOptions {
  /** Process noise as an acceleration (m/s²). Larger follows turns and accelerations faster, smaller smooths more. */
  accelerationNoise: number;
  /** Accuracy used when a fix does not report one (m). */
  defaultAccuracyM: number;
}

export interface KalmanEstimate {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface KalmanFilter2D {
  /** Starts again from this measurement; the velocity is set by the next measurement (two-point initialization). */
  reset(x: number, y: number, t: number, accuracy: number | null): KalmanEstimate;
  /** Predicts to `t` (ms) and corrects with the measurement. Acts as reset() when the filter is empty. */
  update(x: number, y: number, t: number, accuracy: number | null): KalmanEstimate;
  /** Current estimate, null before the first measurement. */
  estimate(): KalmanEstimate | null;
  /**
   * Re-centres the plane: new x = (x - dx) × xScale, new y = y - dy (velocity and covariance of x scaled too).
   * Used when the engine moves the projection origin; the represented positions do not change.
   */
  shiftOrigin(dx: number, dy: number, xScale: number): void;
}

interface Axis {
  pos: number;
  vel: number;
  p00: number;
  p01: number;
  p11: number;
}

/** A reported accuracy of 0 m would make R = 0; no GPS is better than this. */
const MIN_ACCURACY_M = 1;

const isFiniteNumber = (value: number) => Number.isFinite(value);

export function createKalmanFilter(options: KalmanOptions): KalmanFilter2D {
  const q = Math.max(0, options.accelerationNoise);
  const q2 = q * q;

  let ax: Axis | null = null;
  let ay: Axis | null = null;
  let lastT = 0;
  /** False between reset() and the second measurement. */
  let velocityKnown = false;

  const variance = (accuracy: number | null) => {
    const value = accuracy !== null && Number.isFinite(accuracy) ? accuracy : options.defaultAccuracyM;
    const bounded = Math.max(MIN_ACCURACY_M, value);
    return bounded * bounded;
  };

  const newAxis = (pos: number, r: number): Axis => ({ pos, vel: 0, p00: r, p01: 0, p11: 0 });

  const initializeVelocity = (axis: Axis, z: number, r: number, dt: number) => {
    axis.vel = (z - axis.pos) / dt;
    axis.pos = z;
    axis.p11 = (axis.p00 + r) / (dt * dt) + (q2 * dt * dt) / 4;
    axis.p01 = r / dt;
    axis.p00 = r;
  };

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
    velocityKnown = false;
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
      if (dt > 0 && !velocityKnown) {
        initializeVelocity(ax, x, r, dt);
        initializeVelocity(ay, y, r, dt);
        lastT = t;
        velocityKnown = true;
        return { x: ax.pos, y: ay.pos, vx: ax.vel, vy: ay.vel };
      }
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
