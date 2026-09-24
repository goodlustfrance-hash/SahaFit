"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "locales/client";

import { hiitMovesEn } from "../i18n/hiit-moves.en";
import { useOnline } from "./use-online";
import { requestOfflineShell } from "./offline-shell";

import type { ReactNode } from "react";
import type { HiitMediaMap, HiitMoveMedia } from "./move-media";

/**
 * "ok": the exercise library was read (a move without an exercise id really is not in it). "loading": it is being read
 * again from the browser. "unavailable": it could not be read (database unreachable at render, or offline since): no move
 * gets an exercise id, and nothing may claim a move is missing from the library.
 */
export type HiitMediaStatus = "ok" | "loading" | "unavailable";

interface HiitMediaState {
  media: HiitMediaMap;
  status: HiitMediaStatus;
  /** Reads the library again (no-op while offline, loading, or without a way to read it). */
  retry(): void;
}

/**
 * The move data resolved by the server for the /hiit page (exercise ids, thumbnails, database names), shared with every
 * HIIT screen of the page (setup, live screen, summary) without passing it down each component. Empty outside the
 * provider (another page): the screens then show names without thumbnails.
 */
const HiitMediaContext = createContext<HiitMediaState>({ media: {}, status: "ok", retry: () => undefined });

interface HiitMediaProviderProps {
  /** Page data; null when the render could not read the library. */
  media: HiitMediaMap | null;
  /** Reads the library from the browser (a server action); called when the render could not, once online. */
  reload?: () => Promise<HiitMediaMap | null>;
  children: ReactNode;
}

export function HiitMediaProvider({ media, reload, children }: HiitMediaProviderProps) {
  const online = useOnline();
  const [loaded, setLoaded] = useState<HiitMediaMap | null>(media);
  const [loading, setLoading] = useState(false);
  // A new render of the page (router refresh, revalidated navigation) brings its own read of the library; a failed one
  // never discards what the browser read meanwhile
  const [pageMedia, setPageMedia] = useState(media);
  if (media !== pageMedia) {
    setPageMedia(media);
    if (media) setLoaded(media);
  }
  const inFlight = useRef(false);

  const retry = useCallback(() => {
    if (!reload || inFlight.current || (typeof navigator !== "undefined" && navigator.onLine === false)) return;
    inFlight.current = true;
    setLoading(true);
    reload()
      .then((next) => {
        if (next && typeof next === "object") {
          setLoaded(next);
          // The copy the service worker kept was rendered without the library: stored again, complete this time
          requestOfflineShell();
        }
      })
      // A failed request (network, a deploy that changed the action) leaves the library unavailable
      .catch(() => undefined)
      .finally(() => {
        inFlight.current = false;
        setLoading(false);
      });
  }, [reload]);

  // Rendered without the library: read it again now, and each time the network comes back
  const missing = loaded === null;
  useEffect(() => {
    if (missing && online) retry();
  }, [missing, online, retry]);

  const status: HiitMediaStatus = loaded !== null ? "ok" : loading ? "loading" : "unavailable";
  const value = useMemo(() => ({ media: loaded ?? {}, status, retry }), [loaded, status, retry]);
  return <HiitMediaContext.Provider value={value}>{children}</HiitMediaContext.Provider>;
}

/** Every move of the page data, keyed by move key (empty while the library is unavailable). */
export function useHiitMedia(): HiitMediaMap {
  return useContext(HiitMediaContext).media;
}

/** Whether the exercise library could be read, and a way to read it again. */
export function useHiitMediaStatus(): { status: HiitMediaStatus; retry(): void } {
  const { status, retry } = useContext(HiitMediaContext);
  return { status, retry };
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
