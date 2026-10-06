/**
 * Where the workout in progress was started from, when it is a session of a program: the "Resume" bar goes back
 * there (not to the builder, which cannot mark the program session as done), and the program session page picks the
 * workout up again after a visit elsewhere or a reload. Kept on the device next to the workout, for that workout only.
 */
export interface WorkoutOrigin {
  /** The local workout session it belongs to: an origin left by an earlier workout is ignored */
  workoutId: string;
  href: string;
  programSessionId: string;
  sessionProgressId: string;
}

const KEY = "sahafit:workout-origin";

export function setWorkoutOrigin(origin: WorkoutOrigin): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(origin));
  } catch {
    // Storage blocked: the bar falls back to the builder
  }
}

/** The origin of the workout `workoutId`, or null (none, or it belongs to another workout). */
export function getWorkoutOrigin(workoutId: string | null | undefined): WorkoutOrigin | null {
  if (!workoutId) return null;
  try {
    const origin = JSON.parse(localStorage.getItem(KEY) ?? "null") as WorkoutOrigin | null;
    return origin?.workoutId === workoutId && typeof origin.href === "string" && origin.href.startsWith("/") && !origin.href.startsWith("//") ? origin : null;
  } catch {
    return null;
  }
}

export function clearWorkoutOrigin(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear
  }
}
