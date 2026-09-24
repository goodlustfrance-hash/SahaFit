import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useWorkoutSessionStore } from "./workout-session.store";

import type { ExerciseWithAttributes } from "@/entities/exercise/types/exercise.types";

// The builder store pulls in server actions; startWorkout never touches it
vi.mock("@/features/workout-builder/model/workout-builder.store", () => ({
  useWorkoutBuilderStore: { getState: () => ({ setStep: () => {} }) },
}));

/** In-memory Storage; `full` makes every write throw like a browser whose storage is full. */
function createFakeStorage() {
  const values = new Map<string, string>();
  return {
    values,
    full: false,
    getItem: (key: string) => values.get(key) ?? null,
    setItem(key: string, value: string) {
      if (this.full) throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      values.set(key, String(value));
    },
    removeItem: (key: string) => values.delete(key),
  };
}

const exercise = { id: "ex-1", name: "Pompes", attributes: [] } as unknown as ExerciseWithAttributes;

let storage: ReturnType<typeof createFakeStorage>;
const initialState = useWorkoutSessionStore.getState();

beforeEach(() => {
  storage = createFakeStorage();
  vi.stubGlobal("localStorage", storage);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  useWorkoutSessionStore.setState(initialState, true);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("startWorkout", () => {
  it("stores the session and starts the workout", () => {
    expect(useWorkoutSessionStore.getState().startWorkout([exercise], [], [])).toBe(true);

    const state = useWorkoutSessionStore.getState();
    expect(state.isWorkoutActive).toBe(true);
    const stored = JSON.parse(storage.values.get("workoutSessions") ?? "[]");
    expect(stored).toHaveLength(1);
    expect(stored[0].id).toBe(state.session?.id);
    expect(storage.values.get("currentWorkoutSessionId")).toBe(state.session?.id);
  });

  it("does not start when the device refuses to store the session, so nothing is lost at the end", () => {
    storage.full = true;

    expect(useWorkoutSessionStore.getState().startWorkout([exercise], [], [])).toBe(false);

    const state = useWorkoutSessionStore.getState();
    expect(state.isWorkoutActive).toBe(false);
    expect(state.session).toBeNull();
    expect(storage.values.has("workoutSessions")).toBe(false);
    expect(storage.values.has("currentWorkoutSessionId")).toBe(false);
  });
});
