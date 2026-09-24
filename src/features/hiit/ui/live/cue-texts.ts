/**
 * Texts of the live session in the page language: the spoken cues (registered with the controller, see
 * use-cue-formatter.ts), the screen reader line of each interval, and the move names and cues shown on screen.
 *
 * Durations are written for speech ("20 secondes", "1 minute 30 secondes"), never "0:20", which a voice would read as a
 * time of day. A move name comes from i18n (hiit.moves.<key>.name); a move the catalog no longer knows falls back to the
 * names snapshotted at the start (database names), and to null otherwise: the screen shows "—", nothing is made up.
 */
import { catalogEntry } from "../../model/session";
import { isHiitMoveKey } from "../../model/hiit-moves";

import type { TFunction } from "locales/client";
import type { HiitCueFormatter } from "../../service/hiit-controller";
import type { CompiledPlan, HiitCatalogEntry, HiitSettings, IntervalKind, PlanInterval } from "../../model/types";

/** Any real key of the moves dictionary: the dynamic key is cast to it so t() keeps its string return type. */
type MoveNameKey = "hiit.moves.burpee.name";
type MoveCueKey = "hiit.moves.burpee.cue";

/** Display name of a move in the page language; null when the move is unknown (shown as "—"). */
export function moveName(
  t: TFunction,
  locale: string,
  move: string | null,
  catalog?: Record<string, HiitCatalogEntry> | null,
): string | null {
  if (!move) return null;
  if (isHiitMoveKey(move)) return t(`hiit.moves.${move}.name` as MoveNameKey);
  const entry = catalog ? catalogEntry({ catalog }, move) : null;
  if (!entry) return null;
  const name = (locale === "fr" ? entry.nameFr : entry.nameEn).trim();
  return name === "" ? null : name;
}

/** One-line coaching cue of a catalog move; null for a move the catalog does not know. */
export function moveCue(t: TFunction, move: string | null): string | null {
  return move && isHiitMoveKey(move) ? t(`hiit.moves.${move}.cue` as MoveCueKey) : null;
}

export function phaseLabel(t: TFunction, kind: IntervalKind): string {
  switch (kind) {
    case "prepare":
      return t("hiit.live.phase.prepare");
    case "warmup":
      return t("hiit.live.phase.warmup");
    case "work":
      return t("hiit.live.phase.work");
    case "rest":
      return t("hiit.live.phase.rest");
    case "block_rest":
      return t("hiit.live.phase.block_rest");
    default:
      return t("hiit.live.phase.cooldown");
  }
}

/** "20 secondes", "3 minutes", "1 minute 30 secondes"; null for a value that cannot be spoken. */
export function spokenDuration(t: TFunction, ms: number): string | null {
  if (!Number.isFinite(ms) || ms < 0) return null;
  const total = Math.round(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  const secondsText = () => t("hiit.live.announce.seconds", { count: seconds });
  if (minutes === 0) return secondsText();
  const minutesText = t("hiit.live.announce.minutes", { count: minutes });
  if (seconds === 0) return minutesText;
  // Joined by the language ("1 minuto e 30 segundos", "دقيقة واحدة و30 ثانية"): a plain space sounds wrong in some
  return t("hiit.live.announce.minutes_seconds", { minutes: minutesText, seconds: secondsText() });
}

/**
 * "Dernier tour" is said once: at the start of the rest before the last work when there is one (the user hears it while
 * getting ready), otherwise at the start of the last work itself.
 */
const lastRoundAnnouncedBefore = (plan: CompiledPlan, interval: PlanInterval) => plan.intervals[interval.index - 1]?.kind === "rest";

/** Spoken text of every cue of the controller (null: the beep and the vibration only). */
export function createHiitCueFormatter(t: TFunction, locale: string): HiitCueFormatter {
  return (event) => {
    if (event.kind === "finished") return event.early ? t("hiit.live.announce.finished_early") : t("hiit.live.announce.finished");
    const { interval, next, plan, catalog } = event;
    const name = (move: string | null) => moveName(t, locale, move, catalog);
    const duration = spokenDuration(t, interval.durationMs) ?? "";
    switch (interval.kind) {
      case "prepare": {
        const move = name(interval.nextMove);
        return move ? t("hiit.live.announce.prepare", { move }) : t("hiit.live.announce.prepare_no_move");
      }
      case "warmup":
        return t("hiit.live.announce.warmup", { duration });
      case "work": {
        const move = name(interval.move);
        if (!move) return null;
        const block = interval.block ?? 1;
        // The start of a new block is announced first; "3 sur 3" already tells it is the last one
        if (interval.round === 1 && block > 1 && plan.blocks > 1) return t("hiit.live.announce.work_block", { block, blocks: plan.blocks, move });
        if (interval.lastWork && !lastRoundAnnouncedBefore(plan, interval)) return t("hiit.live.announce.work_last", { move });
        return t("hiit.live.announce.work", { move });
      }
      case "rest": {
        const move = name(interval.nextMove);
        if (!move) return t("hiit.live.announce.rest_no_move");
        return next?.lastWork ? t("hiit.live.announce.rest_last", { move }) : t("hiit.live.announce.rest", { move });
      }
      case "block_rest": {
        const move = name(interval.nextMove);
        const block = interval.block ?? 1;
        return move
          ? t("hiit.live.announce.block_rest", { block, duration, move })
          : t("hiit.live.announce.block_rest_no_move", { block, duration });
      }
      default:
        return t("hiit.live.announce.cooldown", { duration });
    }
  };
}

/**
 * Line of the screen reader region for the interval that just started ("Effort, tour 3 sur 8 : Burpees, 20 secondes.").
 * Written once per interval, never every second.
 */
export function intervalScreenReaderText(
  t: TFunction,
  locale: string,
  interval: PlanInterval | null,
  plan: CompiledPlan,
  settings: Pick<HiitSettings, "rounds">,
  catalog: Record<string, HiitCatalogEntry> | null,
): string {
  if (!interval) return t("hiit.live.sr.done");
  const phase = phaseLabel(t, interval.kind);
  const duration = spokenDuration(t, interval.durationMs) ?? "";
  if (interval.kind === "work") {
    const move = moveName(t, locale, interval.move, catalog);
    if (move && interval.round !== null) {
      const round = interval.round;
      const rounds = settings.rounds;
      if (plan.blocks > 1 && interval.block !== null) {
        return t("hiit.live.sr.work_blocks", { block: interval.block, blocks: plan.blocks, round, rounds, move, duration });
      }
      return t("hiit.live.sr.work", { round, rounds, move, duration });
    }
    return t("hiit.live.sr.phase", { phase, duration });
  }
  const upcoming = moveName(t, locale, interval.nextMove, catalog);
  if (interval.kind === "rest" && upcoming) return t("hiit.live.sr.rest", { duration, move: upcoming });
  if (upcoming) return t("hiit.live.sr.phase_next", { phase, duration, move: upcoming });
  return t("hiit.live.sr.phase", { phase, duration });
}
