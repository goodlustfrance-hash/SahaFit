/**
 * What the HIIT screens know about each move beyond the static catalog: the exercise row it maps to (its id is what a
 * saved workout session references), its media, and its database names. Resolved on the server (Prisma, the server
 * action app/[locale]/(app)/hiit/load-move-media.action.ts, called by the page render) and passed to the client as plain
 * data, so the page shell cached by the service worker carries it and the timer works offline. Pure module (no Prisma,
 * no React): tested with vitest.
 *
 * A move without a database row stays usable in the timer (exerciseId null): it is simply never saved as an exercise,
 * because the server would reject the whole session for an unknown exercise id.
 */
import { HIIT_MOVES, hiitMoveSlugEn } from "../model/hiit-moves";
import { hiitMovesFr } from "../i18n/hiit-moves.fr";
import { hiitMovesEn } from "../i18n/hiit-moves.en";

import type { HiitCatalogEntry } from "../model/types";

import { youtubeCaptionParams } from "@/shared/lib/youtube";

export interface HiitMoveMedia {
  key: string;
  /** Exercise row id; null when the move is not in the database (then it is not saved as an exercise). */
  exerciseId: string | null;
  /** Dataset photo, else the thumbnail of the reviewed video; null when neither exists. */
  imageUrl: string | null;
  videoUrl: string | null;
  /** Database names (French, English), used in the saved workout session so history matches the exercise library. */
  nameFr: string;
  nameEn: string;
}

export type HiitMediaMap = Record<string, HiitMoveMedia>;

/** The columns read from the Exercise table. */
export interface ExerciseMediaRow {
  id: string;
  name: string;
  nameEn: string | null;
  slugEn: string | null;
  fullVideoUrl: string | null;
  fullVideoImageUrl: string | null;
}

const MAX_URL_LENGTH = 2048;
const YOUTUBE_ID = /^[A-Za-z0-9_-]{6,20}$/;

/** An https URL, or null: a stored media URL is shown in an <img src>, never anything else (no javascript:, no data:). */
function httpsUrl(value: string | null | undefined): string | null {
  if (typeof value !== "string" || value.length > MAX_URL_LENGTH) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Video id of a YouTube link (watch?v=, youtu.be/, /embed/, /shorts/); null for anything else. */
export function youtubeVideoId(value: string | null | undefined): string | null {
  const href = httpsUrl(value);
  if (!href) return null;
  const url = new URL(href);
  const host = url.hostname.replace(/^(?:www\.|m\.)/, "");
  let id: string | null = null;
  if (host === "youtu.be") id = url.pathname.slice(1).split("/")[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else {
      const match = /^\/(?:embed|shorts)\/([^/?#]+)/.exec(url.pathname);
      id = match ? match[1] : null;
    }
  }
  return id && YOUTUBE_ID.test(id) ? id : null;
}

/** Thumbnail of the move: the dataset photo, else the YouTube thumbnail of its video. */
function imageFor(row: ExerciseMediaRow): string | null {
  const photo = httpsUrl(row.fullVideoImageUrl);
  if (photo) return photo;
  const videoId = youtubeVideoId(row.fullVideoUrl);
  return videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : null;
}

const hasOwn = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key);

/** i18n name of a move (own keys only: "constructor" is not a move). */
function i18nName(dictionary: Record<string, { name: string }>, key: string): string | null {
  return hasOwn(dictionary, key) ? dictionary[key].name : null;
}

const cleanName = (value: string | null | undefined): string | null =>
  typeof value === "string" && value.trim() !== "" ? value.trim().slice(0, 200) : null;

/**
 * One entry per catalog move, matched to its exercise row by slugEn. Rows that match no move are ignored; a move
 * without a row keeps its i18n names and no exercise id. Never throws on odd rows.
 */
export function buildHiitMedia(rows: readonly ExerciseMediaRow[]): HiitMediaMap {
  const bySlug = new Map<string, ExerciseMediaRow>();
  for (const row of rows) {
    if (row && typeof row.slugEn === "string" && typeof row.id === "string" && row.id !== "") bySlug.set(row.slugEn, row);
  }
  const media: HiitMediaMap = {};
  for (const move of HIIT_MOVES) {
    const slug = hiitMoveSlugEn(move.key);
    const row = slug ? bySlug.get(slug) : undefined;
    media[move.key] = {
      key: move.key,
      exerciseId: row ? row.id : null,
      imageUrl: row ? imageFor(row) : null,
      videoUrl: row ? httpsUrl(row.fullVideoUrl) : null,
      nameFr: cleanName(row?.name) ?? i18nName(hiitMovesFr, move.key) ?? move.key,
      nameEn: cleanName(row?.nameEn) ?? i18nName(hiitMovesEn, move.key) ?? move.key,
    };
  }
  return media;
}

/** Slugs of every catalog move, for the database query. */
export function hiitMoveSlugs(): string[] {
  const slugs = HIIT_MOVES.map((move) => hiitMoveSlugEn(move.key)).filter((slug): slug is string => slug !== null);
  return [...new Set(slugs)];
}

/**
 * Catalog snapshot given to the controller at the start: exercise id and names of each move used. A move missing from
 * the page data (database unreachable at render) gets its i18n names and no exercise id: it runs, it is not saved.
 */
export function catalogSnapshot(moves: readonly string[], media: HiitMediaMap): Record<string, HiitCatalogEntry> {
  const snapshot: Record<string, HiitCatalogEntry> = {};
  for (const key of moves) {
    if (hasOwn(snapshot, key)) continue;
    const entry = hasOwn(media, key) ? media[key] : undefined;
    snapshot[key] = {
      exerciseId: entry?.exerciseId ?? null,
      nameFr: entry?.nameFr ?? i18nName(hiitMovesFr, key) ?? key,
      nameEn: entry?.nameEn ?? i18nName(hiitMovesEn, key) ?? key,
    };
  }
  return snapshot;
}

/** What can show how a move is done. */
export interface MoveDemo {
  /** The dataset model's start and end photos (they alternate), or the single frame of the move's video; empty without either. */
  frames: string[];
  /** True for the model's two photos (animated), false for a video frame or nothing. */
  animated: boolean;
  /** YouTube id of the move's video, if it has one. */
  videoId: string | null;
}

const DATASET_START_FRAME = "/0.jpg";

/** The demonstration of a move from its page data: the dataset stores the start photo ".../0.jpg" next to the end one ".../1.jpg". */
export function moveDemo(media: Pick<HiitMoveMedia, "imageUrl" | "videoUrl"> | null | undefined): MoveDemo {
  const imageUrl = media?.imageUrl ?? null;
  const videoId = youtubeVideoId(media?.videoUrl);
  if (imageUrl && imageUrl.endsWith(DATASET_START_FRAME)) {
    return { frames: [imageUrl, `${imageUrl.slice(0, -DATASET_START_FRAME.length)}/1.jpg`], animated: true, videoId };
  }
  return { frames: imageUrl ? [imageUrl] : [], animated: false, videoId };
}

/**
 * Player of a move's video, loaded only after a tap: privacy-enhanced domain, subtitles in the page language from the
 * start (translated by YouTube when the coach speaks another language). Muted during a session: the timer speaks.
 */
export function moveVideoEmbedUrl(videoId: string, options: { locale: string; muted?: boolean }): string {
  const params = new URLSearchParams({
    autoplay: "1",
    playsinline: "1",
    rel: "0",
    modestbranding: "1",
    iv_load_policy: "3",
    ...youtubeCaptionParams(options.locale),
  });
  if (options.muted) params.set("mute", "1");
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${params}`;
}
