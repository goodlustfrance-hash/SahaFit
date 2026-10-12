/**
 * Keeps the screen on during a run (Screen Wake Lock API).
 *
 * It works under some conditions only: the page must be visible, some browsers refuse it in power saving mode, and
 * the browser releases it whenever the page is hidden. It never prevents a manual lock of the phone, and a locked
 * screen may stop the GPS of a web page: it helps, it does not guarantee background tracking.
 * While enabled, the lock is requested again each time the page becomes visible, at once when the browser releases it
 * while the page stays visible (power saving switched on during the run), and, after a refusal on a visible page, at
 * the next touch or key press (the refusal may have been temporary, and a request made in a gesture has the best
 * chance). A lock lost on a visible page therefore goes from "active" straight to "denied" when it cannot be taken
 * back: the run tracker alerts the runner on that transition.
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
  /** The next touches and key presses of the page (absent: no retry on a gesture). */
  onUserGesture?(listener: () => void): () => void;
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
    onUserGesture(listener) {
      if (!hasDocument) return () => undefined;
      // Capture: the black running screen stops every touch, and a touch on it must still retry
      const options = { capture: true, passive: true } as const;
      document.addEventListener("pointerdown", listener, options);
      document.addEventListener("keydown", listener, options);
      return () => {
        document.removeEventListener("pointerdown", listener, options);
        document.removeEventListener("keydown", listener, options);
      };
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
  let stopGesture: (() => void) | null = null;

  const set = (next: WakeLockState) => {
    if (next === current) return;
    current = next;
    for (const listener of [...listeners]) listener(next);
  };

  const held = () => sentinel !== null && !sentinel.released;

  const stopGestureRetry = () => {
    stopGesture?.();
    stopGesture = null;
  };

  /** After a failed request on a visible page: the next touch or key press asks again (until it succeeds). */
  const retryOnGesture = () => {
    if (stopGesture || !wanted) return;
    stopGesture =
      environment().onUserGesture?.(() => {
        if (wanted && environment().visible() && !held()) void acquire();
      }) ?? null;
  };

  const onRelease = () => {
    sentinel = null;
    if (!wanted) return;
    // Released on a visible page (power saving, the system): asked again at once, the state stays "active" meanwhile
    // so that a lock that cannot be taken back reads "active" → "denied". Page hidden: asked again when it is visible
    if (environment().visible()) void acquire();
    else set("inactive");
  };

  function acquire(): Promise<WakeLockState> {
    if (requesting) return requesting;
    const env = environment();
    if (!env.request) {
      set("unsupported");
      return Promise.resolve(current);
    }
    if (held()) {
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
        stopGestureRetry();
        set("active");
      } catch (error) {
        // Refused while hidden: retried on the next visibility change. Refused while visible: denied (power saving...),
        // and retried at the next gesture
        const visible = env.visible();
        set(errorName(error) === "NotAllowedError" && visible ? "denied" : "inactive");
        if (visible) retryOnGesture();
      } finally {
        requesting = null;
      }
      return current;
    })();
    return requesting;
  }

  return {
    enable() {
      wanted = true;
      if (!stopVisibility) {
        stopVisibility = environment().onVisibilityChange(() => {
          if (wanted && environment().visible() && !held()) void acquire();
        });
      }
      return acquire();
    },

    async disable() {
      wanted = false;
      stopVisibility?.();
      stopVisibility = null;
      stopGestureRetry();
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
