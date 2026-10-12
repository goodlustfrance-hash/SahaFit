import { formatNumber } from "../format-ui";

import type { TFunction } from "locales/client";
import type { AnnouncementEvent, AnnouncementFormatter } from "../../service/run-tracker";
import type { IntervalPhase } from "../../model/intervals";

/**
 * Spoken texts of the run (laps, goal marks, interval phases, automatic pauses, and the warnings of a browser page:
 * tracking interrupted, screen about to go off), in the language of the page.
 * Numbers are written for speech ("5 minutes 12", "1,5 kilomètre"), never as "5:12" that a voice would read as a time.
 */

function spokenDuration(t: TFunction, ms: number): string | null {
  if (!Number.isFinite(ms) || ms < 0) return null;
  const total = Math.round(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(t("running.announce.hours", { count: hours }));
  if (minutes > 0) parts.push(t("running.announce.minutes", { count: minutes }));
  if (seconds > 0 || parts.length === 0) parts.push(t("running.announce.seconds", { count: seconds }));
  return parts.join(" ");
}

/** An interruption is said in whole minutes from one minute on ("3 minutes", not "3 minutes 12 seconds"): a short cue. */
const roundedForSpeech = (ms: number) => (ms >= 60_000 ? Math.round(ms / 60_000) * 60_000 : ms);

/** "5 minutes 12" per km; null when the pace is unknown. */
function spokenPace(t: TFunction, secPerKm: number | null): string | null {
  if (secPerKm === null || !Number.isFinite(secPerKm) || secPerKm <= 0) return null;
  const total = Math.round(secPerKm);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  const minutesText = t("running.announce.minutes", { count: minutes });
  return seconds > 0 ? `${minutesText} ${seconds}` : minutesText;
}

function spokenDistance(t: TFunction, meters: number, locale: string): string | null {
  if (!Number.isFinite(meters) || meters < 0) return null;
  // Truncated to the metre / to 10 m (never announce metres not run yet); the epsilon absorbs 999.9999999 for 1000
  const wholeMeters = Math.floor(meters + 1e-6);
  if (wholeMeters < 1000) return t("running.announce.meters", { count: wholeMeters });
  const hundredths = Math.floor((meters + 1e-6) / 10);
  if (hundredths % 100 === 0) return t("running.announce.kilometers", { count: hundredths / 100 });
  return t("running.announce.kilometers_decimal", { distance: formatNumber(hundredths / 100, locale, 2) });
}

function spokenTarget(t: TFunction, phase: IntervalPhase, locale: string): string | null {
  return phase.target.type === "time" ? spokenDuration(t, phase.target.ms) : spokenDistance(t, phase.target.meters, locale);
}

/** `intervalRepeats` gives the number of repeats of the interval plan of the run in progress (null without plan). */
export function createAnnouncementFormatter(t: TFunction, locale: string, intervalRepeats: () => number | null): AnnouncementFormatter {
  return (event: AnnouncementEvent) => {
    switch (event.kind) {
      case "lap": {
        const distance = spokenDistance(t, event.lap.distanceM, locale);
        const time = spokenDuration(t, event.lap.durationMs);
        if (!distance || !time) return null;
        const pace = spokenPace(t, event.lap.paceSecPerKm);
        const text = t("running.announce.lap", { n: event.lap.index + 1, distance, time });
        return pace ? `${text} ${t("running.announce.lap_pace", { pace })}` : text;
      }
      case "goal":
        return t("running.announce.goal_milestone", { percent: event.milestone });
      case "goal_reached":
        return t("running.announce.goal_reached");
      case "phase": {
        const target = spokenTarget(t, event.phase, locale) ?? "";
        const repeats = intervalRepeats();
        switch (event.phase.kind) {
          case "warmup":
            return t("running.announce.phase_warmup", { target });
          case "work":
            return repeats !== null && event.phase.repeat !== null
              ? t("running.announce.phase_work", { n: event.phase.repeat, total: repeats, target })
              : t("running.announce.phase_work_single", { target });
          case "recovery":
            return t("running.announce.phase_recovery", { target });
          default:
            return t("running.announce.phase_cooldown", { target });
        }
      }
      case "intervals_done":
        return t("running.announce.intervals_done");
      case "auto_pause":
        return t("running.announce.auto_pause");
      case "auto_resume":
        return t("running.announce.auto_resume");
      case "interrupted": {
        const duration = spokenDuration(t, roundedForSpeech(event.durationMs));
        return duration ? t("running.announce.interrupted", { duration }) : null;
      }
      case "screen_lost":
        return t("running.announce.screen_lost");
      default:
        return null;
    }
  };
}
