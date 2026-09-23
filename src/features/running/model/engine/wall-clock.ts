/**
 * One correction of the system clock shared by every record of a run.
 *
 * Events (`at`), fix reception times (`receivedAt`) and step samples (`at`) are all stamped with Date.now() by the
 * service, so a change of the device clock (network time correction, manual change) moves all of them at once. The
 * records are applied in seq order, which is the order in which they were stamped: a record stamped clearly earlier
 * than the latest record seen (more than SETBACK_TOLERANCE_MS) means that the clock was set back. From that record on,
 * every time is shifted by the same offset, so that the timeline stays continuous and events, fixes and steps stay
 * on one time base (fixes after a set-back are neither "out of order" nor dated before the pause they follow).
 *
 * - An event earlier than the previous event is always a set-back (events are stamped in order), whatever the
 *   amount. Between an event and a fix, small differences are ordinary (a fix is stamped when the browser delivers
 *   it, and delivery takes some time) and are not corrected.
 * - The real duration of the jump is unknown: the first record after it is placed right after the latest record
 *   (plus SETBACK_SPACING_MS for a fix, the usual GPS interval, so that it is not taken for a duplicate).
 * - Step samples may be dated in the past on purpose (the origin of a provider): they are shifted by the current
 *   offset but never detect a set-back. `data.since` and `data.lastSeenAt` are shifted the same way.
 * - A clock moved forward cannot be told from a real silence: it is not corrected.
 * Pure and deterministic, so the replay finds the same corrections.
 */

/** A record stamped this much earlier than the latest one means that the clock was set back. */
export const SETBACK_TOLERANCE_MS = 2_000;
/** Spacing given to the first fix after a set-back (the real spacing is unknown; 1 s is the usual GPS rate). */
export const SETBACK_SPACING_MS = 1_000;

export interface WallStamp {
  /** Corrected time. */
  t: number;
  /** True when this record revealed a set-back of the clock. */
  setBack: boolean;
}

export interface WallClock {
  /** Corrected time of an event or of a fix reception, detecting set-backs. null when `raw` is not finite. */
  stamp(raw: number, kind: "event" | "fix"): WallStamp | null;
  /** The current correction applied to another time of the same clock (step sample, data.since, now...). */
  corrected(raw: number): number;
  /** Latest corrected event time. */
  lastEventAt(): number | null;
  /** Latest corrected time of any record seen (including the ones given to note()). */
  latest(): number | null;
  /** Remembers the time of a record that must not detect set-backs (step sample, record after the finish). */
  note(raw: number): void;
  /** Current offset added to the raw times (ms, ≥ 0). */
  offset(): number;
  /** Number of set-backs detected. */
  adjustments(): number;
}

export function createWallClock(): WallClock {
  let offset = 0;
  let adjustments = 0;
  let latestRecord: number | null = null;
  let latestEvent: number | null = null;
  let latestAny: number | null = null;

  const remember = (t: number) => {
    latestAny = latestAny === null ? t : Math.max(latestAny, t);
  };

  return {
    stamp(raw, kind) {
      if (!Number.isFinite(raw)) return null;
      let t = raw + offset;
      let shift = 0;
      if (latestRecord !== null && t < latestRecord - SETBACK_TOLERANCE_MS) {
        shift = latestRecord - t + (kind === "fix" ? SETBACK_SPACING_MS : 0);
      } else if (kind === "event" && latestEvent !== null && t < latestEvent) {
        shift = latestEvent - t;
      }
      if (shift > 0) {
        offset += shift;
        adjustments++;
        t += shift;
      }
      latestRecord = latestRecord === null ? t : Math.max(latestRecord, t);
      if (kind === "event") latestEvent = latestEvent === null ? t : Math.max(latestEvent, t);
      remember(t);
      return { t, setBack: shift > 0 };
    },
    corrected: (raw) => raw + offset,
    lastEventAt: () => latestEvent,
    latest: () => latestAny,
    note(raw) {
      if (Number.isFinite(raw)) remember(raw + offset);
    },
    offset: () => offset,
    adjustments: () => adjustments,
  };
}
