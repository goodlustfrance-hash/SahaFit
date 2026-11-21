/**
 * Follow-along workout videos of the /hiit/videos page ("Séances vidéo cardio"): complete sessions on YouTube that
 * the user does along with the coach, as a complement to the interval timer. Pure data, no React: tests and the page import it.
 *
 * Every video was found by web search on 2026-09-24 and accepted by at least 2 of 3 independent reviewers (one complete
 * follow-along session of its category, established fitness channel, no misleading weight-loss promise, regular video),
 * and its id was confirmed in search results. The French sessions added next (the app shows French first; the others
 * play with subtitles in the page language) were proposed by one search and confirmed by a second, independent one.
 * Titles are the published ones, shortened (emojis, channel names, weight-loss and fat-burning promises left out: they
 * are the card headings and the player titles). The videos are not validated by a coach and nobody watched them in
 * full; `pnpm run videos:check` also checks them (private, deleted, blocked in France or not embeddable: remove them
 * here then).
 */

import { youtubeCaptionParams } from "@/shared/lib/youtube";

export const VIDEO_ROUTINE_CATEGORIES = ["hiit", "tabata", "low_impact", "walking", "full_body", "express"] as const;
export type VideoRoutineCategory = (typeof VIDEO_ROUTINE_CATEGORIES)[number];

/** Spoken language of the video; "none": music and on-screen timer only, for every language. */
export type VideoRoutineLanguage = "fr" | "en" | "none";

export interface VideoRoutine {
  /** YouTube video id (11 characters). */
  videoId: string;
  category: VideoRoutineCategory;
  /** Title as published on YouTube, shortened, without any weight-loss or fat-burning promise (card heading, player title). */
  title: string;
  channel: string;
  language: VideoRoutineLanguage;
  minutes: number;
  level: "beginner" | "intermediate";
  /** True only when the session is known to have no jumps (low impact); unknown counts as false. */
  noJumps: boolean;
}

/** In display order: French videos first in each category, then the international ones. */
export const VIDEO_ROUTINES: readonly VideoRoutine[] = [
  // HIIT
  {
    videoId: "rBzfjaUZNNw",
    category: "hiit",
    title: "20MIN CARDIO EXPRESS ! Tonification, rapide",
    channel: "Sissy Mua",
    language: "fr",
    minutes: 20,
    level: "intermediate",
    noJumps: false,
  },
  {
    videoId: "H5TD8_PKL1c",
    category: "hiit",
    title: "20 minutes cardio intensif ! (sans matériel à la maison)",
    channel: "Tibo InShape",
    language: "fr",
    minutes: 20,
    level: "intermediate",
    noJumps: false,
  },
  {
    videoId: "mxhw3-x4xL4",
    category: "hiit",
    title: "HIIT INTENSE 20 MIN - DEBUTANT",
    channel: "FlashFitHome",
    language: "fr",
    minutes: 20,
    level: "beginner",
    noJumps: false,
  },
  {
    videoId: "-4aTf4TlQnI",
    category: "hiit",
    title: "20 Minute Bodyweight HIIT Workout",
    channel: "The Body Coach TV (Joe Wicks)",
    language: "en",
    minutes: 20,
    level: "intermediate",
    noJumps: false,
  },
  {
    videoId: "1skBf6h2ksI",
    category: "hiit",
    title: "15 MIN FULL BODY HIIT WORKOUT - No Equipment",
    channel: "Pamela Reif",
    language: "none",
    minutes: 15,
    level: "intermediate",
    noJumps: false,
  },
  // Tabata
  {
    videoId: "mw_t8kj9qRw",
    category: "tabata",
    title: "20 MIN CARDIO TABATA EXPRESS ! Intense",
    channel: "Sissy Mua",
    language: "fr",
    minutes: 20,
    level: "intermediate",
    noJumps: false,
  },
  {
    videoId: "1jiATS9Ztvc",
    category: "tabata",
    title: "20 MIN HIIT INTENSE TABATA FULL BODY",
    channel: "FlashFitHome",
    language: "fr",
    minutes: 20,
    level: "intermediate",
    noJumps: false,
  },
  {
    videoId: "9XbDfaZKb8k",
    category: "tabata",
    title: "10 MIN BEGINNER EXPRESS TABATA WORKOUT",
    channel: "growwithjo",
    language: "en",
    minutes: 10,
    level: "beginner",
    noJumps: false,
  },
  {
    videoId: "dRngqiyLQ3Y",
    category: "tabata",
    title: "15 Minute TABATA Workout",
    channel: "The Body Coach TV (Joe Wicks)",
    language: "en",
    minutes: 15,
    level: "intermediate",
    noJumps: false,
  },
  // Low-impact cardio, no jumps
  {
    videoId: "pWy74K1LZvM",
    category: "low_impact",
    title: "CARDIO SANS SAUT 20 MIN - CARDIO DEBUTANT",
    channel: "FlashFitHome",
    language: "fr",
    minutes: 20,
    level: "beginner",
    noJumps: true,
  },
  {
    videoId: "MeAInLOJXsk",
    category: "low_impact",
    title: "CARDIO SANS SAUT 25 MIN - SANS IMPACT",
    channel: "FlashFitHome",
    language: "fr",
    minutes: 25,
    level: "beginner",
    noJumps: true,
  },
  {
    videoId: "0B0jY9hS7Q8",
    category: "low_impact",
    title: "HIIT cardio surprise SANS SAUT - No Repeat facile 15 min",
    channel: "Jessica Mellet - Move Your Fit",
    language: "fr",
    minutes: 15,
    level: "beginner",
    noJumps: true,
  },
  {
    videoId: "9K1dsiGC__A",
    category: "low_impact",
    title: "30 MIN LOW IMPACT Full Body Cardio (No Repeats) | No Jumping & No Equipment",
    channel: "growwithjo",
    language: "en",
    minutes: 30,
    level: "beginner",
    noJumps: true,
  },
  // Indoor walking
  {
    videoId: "FpzlR5fZ_w4",
    category: "walking",
    title: "20 Min - MARCHE ACTIVE à la maison - En douceur et sans saut",
    channel: "FlashFitHome",
    language: "fr",
    minutes: 20,
    level: "beginner",
    noJumps: true,
  },
  {
    videoId: "-glRZxnbrpY",
    category: "walking",
    title: "30 Min - CARDIO MARCHE ACTIVE - Sans impacts",
    channel: "FlashFitHome (Marine Biren)",
    language: "fr",
    minutes: 30,
    level: "intermediate",
    noJumps: true,
  },
  {
    videoId: "7BP8jroBYo0",
    category: "walking",
    title: "20 MIN Marche rapide à la maison",
    channel: "Incifit",
    language: "fr",
    minutes: 20,
    level: "beginner",
    noJumps: true,
  },
  {
    videoId: "NlVndT8-B5U",
    category: "walking",
    title: "FAST walking in 15 Minutes | Lunch Break Workout",
    channel: "growwithjo",
    language: "en",
    minutes: 15,
    level: "beginner",
    noJumps: true,
  },
  // Full-body circuit
  {
    videoId: "bpj-jgfuMBc",
    category: "full_body",
    title: "ROUTINE FULL BODY (30 min) - sans matériel",
    channel: "Lucile Woodward",
    language: "fr",
    minutes: 30,
    level: "intermediate",
    noJumps: false,
  },
  {
    videoId: "p4xHTiE3ggo",
    category: "full_body",
    title: "Routine Fitness sans matériel (30 min)",
    channel: "Lucile Woodward",
    language: "fr",
    minutes: 30,
    level: "beginner",
    noJumps: false,
  },
  {
    videoId: "UumdlbN_gug",
    category: "full_body",
    title: "25 MIN HIIT COMPLET CARDIO RENFO SANS MATERIEL",
    channel: "FlashFitHome",
    language: "fr",
    minutes: 25,
    level: "intermediate",
    noJumps: false,
  },
  {
    videoId: "DiLgB1ToOBo",
    category: "full_body",
    title: "30 Minute CARDIO WORKOUT for BEGINNERS",
    channel: "The Body Coach TV (Joe Wicks)",
    language: "en",
    minutes: 30,
    level: "beginner",
    noJumps: false,
  },
  {
    videoId: "Emu7uB59E2g",
    category: "full_body",
    title: "30 Minute FULL BODY HIIT Workout // No Equipment",
    channel: "Heather Robertson",
    language: "none",
    minutes: 30,
    level: "intermediate",
    noJumps: false,
  },
  // Express, 10 minutes
  {
    videoId: "-5Js7uUsKMA",
    category: "express",
    title: "10 min CARDIO FULL BODY - Sans impact",
    channel: "Jessica Mellet - Move Your Fit",
    language: "fr",
    minutes: 10,
    level: "beginner",
    noJumps: true,
  },
  {
    videoId: "aAtHycAFzBo",
    category: "express",
    title: "10MIN CARDIO EXPRESS ! Rapide, sans matériel, intense",
    channel: "Sissy Mua",
    language: "fr",
    minutes: 10,
    level: "intermediate",
    noJumps: false,
  },
  {
    videoId: "5vMYLB-cWhk",
    category: "express",
    title: "10 Minute Ultimate Beginners HIIT",
    channel: "The Body Coach TV (Joe Wicks)",
    language: "en",
    minutes: 10,
    level: "beginner",
    noJumps: true,
  },
  {
    videoId: "gFeEUq2624Q",
    category: "express",
    title: "10 MIN SILENT CARDIO / No Jumping - neighbor friendly / No Equipment",
    channel: "Pamela Reif",
    language: "none",
    minutes: 10,
    level: "intermediate",
    noJumps: true,
  },
];

/** The routines of each category, in display order; categories without a routine are left out. */
export function routinesByCategory(routines: readonly VideoRoutine[] = VIDEO_ROUTINES): Array<[VideoRoutineCategory, VideoRoutine[]]> {
  return VIDEO_ROUTINE_CATEGORIES.map((category): [VideoRoutineCategory, VideoRoutine[]] => [
    category,
    routines.filter((routine) => routine.category === category),
  ]).filter(([, list]) => list.length > 0);
}

/** Thumbnail of a video: YouTube serves "hqdefault" (480x360) for every public video. */
export function routineThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;
}

/**
 * Player of a routine, loaded only after the tap (no YouTube request before): privacy-enhanced domain, sound on (the
 * coach speaks), fullscreen allowed, no suggestions from other channels at the end, YouTube's logo, title and controls
 * left as they are. With `captionLocale`, subtitles in that locale are on from the start (see `needsCaptions`).
 */
export function routineEmbedUrl(videoId: string, captionLocale?: string): string {
  const params = new URLSearchParams({
    autoplay: "1",
    rel: "0",
    playsinline: "1",
    enablejsapi: "1",
    ...youtubeCaptionParams(captionLocale),
  });
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${params}`;
}

/**
 * Whether a routine is spoken in another language than the user's: its player then starts with subtitles in the
 * user's language (e.g. French subtitles on an English coach, Spanish ones on a French coach). Music-only videos and
 * videos in the user's own language play without.
 */
export function needsCaptions(routine: Pick<VideoRoutine, "language">, locale: string): boolean {
  return routine.language !== "none" && routine.language !== locale.split("-")[0];
}

/** The video on YouTube itself (when the player cannot load, e.g. embedding disabled later by its author). */
export function routineWatchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}
