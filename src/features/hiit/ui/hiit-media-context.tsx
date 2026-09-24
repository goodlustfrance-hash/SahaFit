"use client";

import { createContext, useContext } from "react";
import { useI18n } from "locales/client";

import { hiitMovesEn } from "../i18n/hiit-moves.en";

import type { ReactNode } from "react";
import type { HiitMediaMap, HiitMoveMedia } from "./move-media";

/**
 * The move data resolved by the server for the /hiit page (exercise ids, thumbnails, database names), shared with every
 * HIIT screen of the page (setup, live screen, summary) without passing it down each component. Empty outside the
 * provider (another page) and when the database could not be read: the screens then show names without thumbnails.
 */
const HiitMediaContext = createContext<HiitMediaMap>({});

export function HiitMediaProvider({ media, children }: { media: HiitMediaMap; children: ReactNode }) {
  return <HiitMediaContext.Provider value={media}>{children}</HiitMediaContext.Provider>;
}

/** Every move of the page data, keyed by move key. */
export function useHiitMedia(): HiitMediaMap {
  return useContext(HiitMediaContext);
}

/** Page data of one move (thumbnail, exercise id), or null when the page has none for it. */
export function useHiitMoveMedia(key: string | null | undefined): HiitMoveMedia | null {
  const media = useHiitMedia();
  return key && Object.prototype.hasOwnProperty.call(media, key) ? media[key] : null;
}

type MoveKey = keyof typeof hiitMovesEn;

const isMoveKey = (key: string): key is MoveKey => Object.prototype.hasOwnProperty.call(hiitMovesEn, key);

export interface MoveText {
  name: string;
  /** Short coaching cue; empty for an unknown move. */
  cue: string;
}

/**
 * Localized name and cue of a move (hiit.moves.<key>), in the page language. An unknown key (older stored settings)
 * falls back to the given name (the catalog snapshot of a run) or the key itself, never an empty label.
 */
export function useMoveText(): (key: string, fallbackName?: string | null) => MoveText {
  const t = useI18n();
  return (key, fallbackName) => {
    if (!isMoveKey(key)) return { name: fallbackName || key, cue: "" };
    return { name: String(t(`hiit.moves.${key}.name`)), cue: String(t(`hiit.moves.${key}.cue`)) };
  };
}
