/**
 * Keeps the screen on during a run (Screen Wake Lock API).
 *
 * It works under some conditions only: the page must be visible, some browsers refuse it in power saving mode, and
 * the browser releases it whenever the page is hidden. It never prevents a manual lock of the phone, and a locked
 * screen may stop the GPS of a web page: it helps, it does not guarantee background tracking.
 * While enabled, the lock is requested again each time the page becomes visible.
 */

export type WakeLockState = "active" | "inactive" | "unsupported" | "denied";

export interface WakeLockController {
  enable(): Promise<WakeLockState>;
  disable(): Promise<void>;
  state(): WakeLockState;
  subscribe(listener: (state: WakeLockState) => void): () => void;
}

interface SentinelLike {
  released?: boolean;
  release(): Promise<void>;
  addEventListener(type: "release", listener: () => void): void;
  removeEventListener?(type: "release", listener: () => void): void;
}

export interface WakeLockEnvironment {
  request: ((type: "screen") => Promise<SentinelLike>) | null;
  visible(): boolean;
  onVisibilityChange(listener: () => void): () => void;
}

function browserWakeLockEnvironment(): WakeLockEnvironment {
  const nav =
    typeof navigator === "undefined"
      ? undefined
      : (navigator as Navigator & { wakeLock?: { request(type: "screen"): Promise<SentinelLike> } });
  const lock = nav?.wakeLock;
  const hasDocument = typeof document !== "undefined";
  return {
    request: lock && typeof lock.request === "function" ? (type) => lock.request(type) : null,
    visible: () => !hasDocument || document.visibilityState === "visible",
    onVisibilityChange(listener) {
      if (!hasDocument) return () => undefined;
      document.addEventListener("visibilitychange", listener);
      return () => document.removeEventListener("visibilitychange", listener);
    },
  };
}

const errorName = (error: unknown) => (error && typeof error === "object" && "name" in error ? String(error.name) : "");

export function createWakeLock(environment: () => WakeLockEnvironment = browserWakeLockEnvironment): WakeLockController {
  const listeners = new Set<(state: WakeLockState) => void>();
  let current: WakeLockState = "inactive";
  let wanted = false;
  let sentinel: SentinelLike | null = null;
  let requesting: Promise<WakeLockState> | null = null;
  let stopVisibility: (() => void) | null = null;

  const set = (next: WakeLockState) => {
    if (next === current) return;
    current = next;
    for (const listener of [...listeners]) listener(next);
  };

  const onRelease = () => {
    sentinel = null;
    // Released by the browser (page hidden...): requested again when the page is visible
    if (wanted) set("inactive");
  };

  const acquire = (): Promise<WakeLockState> => {
    if (requesting) return requesting;
    const env = environment();
    if (!env.request) {
      set("unsupported");
      return Promise.resolve(current);
    }
    if (sentinel && !sentinel.released) {
      set("active");
      return Promise.resolve(current);
    }
    const request = env.request;
    requesting = (async () => {
      try {
        const lock = await request("screen");
        if (!wanted) {
          // Disabled while the request was pending
          await lock.release().catch(() => undefined);
          return current;
        }
        sentinel = lock;
        lock.addEventListener("release", onRelease);
        set("active");
      } catch (error) {
        // Refused while hidden: retried on the next visibility change. Refused while visible: denied (power saving...)
        set(errorName(error) === "NotAllowedError" && env.visible() ? "denied" : "inactive");
      } finally {
        requesting = null;
      }
      return current;
    })();
    return requesting;
  };

  return {
    enable() {
      wanted = true;
      if (!stopVisibility) {
        stopVisibility = environment().onVisibilityChange(() => {
          if (wanted && environment().visible() && (!sentinel || sentinel.released)) void acquire();
        });
      }
      return acquire();
    },

    async disable() {
      wanted = false;
      stopVisibility?.();
      stopVisibility = null;
      const lock = sentinel;
      sentinel = null;
      if (lock) {
        lock.removeEventListener?.("release", onRelease);
        await lock.release().catch(() => undefined);
      }
      if (current !== "unsupported") set("inactive");
    },

    state() {
      if (current === "inactive" && !environment().request) return "unsupported";
      return current;
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
