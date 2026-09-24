import type { WorkoutSession } from "./types/workout-session";

const STORAGE_KEY = "workoutSessions";
const MAX_SESSIONS = 10;
const CURRENT_SESSION_KEY = "currentWorkoutSessionId";

// A stored entry is only usable when it has the fields every reader relies on (list, sync, statistics).
function isStoredSession(value: unknown): value is WorkoutSession {
  if (typeof value !== "object" || value === null) return false;
  const session = value as Partial<WorkoutSession>;
  return typeof session.id === "string" && typeof session.startedAt === "string" && Array.isArray(session.exercises);
}

function getAll(): WorkoutSession[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    // Corrupted or foreign JSON (null, an object, broken entries) must never crash the history, the builder or the sync
    return Array.isArray(parsed) ? parsed.filter(isStoredSession) : [];
  } catch {
    return [];
  }
}

/**
 * Keeps at most MAX_SESSIONS entries by dropping synced ones only, oldest first (sessions are appended, so array order is
 * age order). An unsynced session (active, or completed and waiting for the upload, e.g. a guest or offline) is the only
 * copy of the workout: it is never dropped, even beyond the cap.
 */
export function capWorkoutSessions(sessions: WorkoutSession[], max = MAX_SESSIONS): WorkoutSession[] {
  let excess = sessions.length - max;
  if (excess <= 0) return sessions;
  return sessions.filter((session) => {
    if (excess > 0 && session.status === "synced") {
      excess--;
      return false;
    }
    return true;
  });
}

function write(sessions: WorkoutSession[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns false when the browser refused the write (quota, storage blocked), so a caller can tell the user. `keepId` is the
 * session being written: never dropped to make room.
 */
function saveAll(sessions: WorkoutSession[], keepId?: string): boolean {
  if (write(capWorkoutSessions(sessions))) return true;
  // Quota exceeded: synced sessions already live on the server, so retry with the unsynced ones only
  let kept = sessions.filter((session) => session.status !== "synced");
  if (write(kept)) return true;
  // Still full (a guest's sessions are never synced, so they only grow): the oldest completed sessions go, one at a time,
  // rather than refusing every new workout. Never the active one, nor the one being written.
  for (;;) {
    const oldest = kept.findIndex((session) => session.status === "completed" && session.id !== keepId);
    if (oldest === -1) break;
    kept = kept.filter((_, index) => index !== oldest);
    if (write(kept)) {
      console.warn("Local storage full: the oldest workout sessions of this device were removed");
      return true;
    }
  }
  console.warn("Workout sessions could not be saved in local storage");
  return false;
}

function getById(id: string): WorkoutSession | undefined {
  return getAll().find((s) => s.id === id);
}

function setCurrent(id: string) {
  try {
    localStorage.setItem(CURRENT_SESSION_KEY, id);
  } catch {
    // Only the resume pointer of the builder is lost; the session itself is in STORAGE_KEY
  }
}

function getCurrent(): string | null {
  try {
    return localStorage.getItem(CURRENT_SESSION_KEY);
  } catch {
    return null;
  }
}

export const workoutSessionLocal = {
  getAll,
  getActive: () => getAll().find((s) => s.status === "active"),
  /** Returns true when the session was persisted. */
  add: (session: WorkoutSession): boolean => {
    const sessions = getAll();
    sessions.push(session);
    return saveAll(sessions, session.id);
  },
  update: (id: string, data: Partial<WorkoutSession>) => {
    const sessions = getAll().map((s) => (s.id === id ? { ...s, ...data } : s));
    saveAll(sessions, id);
  },
  remove: (id: string) => {
    const sessions = getAll().filter((s) => s.id !== id);
    saveAll(sessions);
  },
  /**
   * The upload succeeded. With `sent` (the copy that was uploaded), the session is marked synced (then purged) only when
   * it did not change meanwhile, e.g. a feeling given while the upload ran: a changed copy stays "completed", so the next
   * pass sends it again (the server updates the existing session).
   */
  markSynced: (id: string, serverId: string, sent?: WorkoutSession) => {
    const sessions = getAll().map((s) => {
      if (s.id !== id) return s;
      const changed = sent !== undefined && JSON.stringify(s) !== JSON.stringify(sent);
      return changed ? { ...s, serverId } : { ...s, status: "synced" as const, serverId };
    });
    saveAll(sessions, id);
  },
  purgeSynced: () => {
    const sessions = getAll().filter((s) => s.status !== "synced");
    saveAll(sessions);
  },
  getById,
  setCurrent,
  getCurrent,
};
