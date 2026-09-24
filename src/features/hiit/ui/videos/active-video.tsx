"use client";

import { createContext, useContext, useMemo, useState } from "react";

import type { ReactNode } from "react";

interface ActiveVideoState {
  activeId: string | null;
  play(videoId: string): void;
}

const ActiveVideoContext = createContext<ActiveVideoState | null>(null);

/**
 * One playing video per page: starting a video unmounts the player of the previous one, which stops it (two coaches
 * talking at once, one of them off-screen, is never what the user wants).
 */
export function ActiveVideoProvider({ children }: { children: ReactNode }) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const value = useMemo(() => ({ activeId, play: setActiveId }), [activeId]);
  return <ActiveVideoContext.Provider value={value}>{children}</ActiveVideoContext.Provider>;
}

/** Whether this video plays, and how to start it; a card outside a provider plays on its own. */
export function useActiveVideo(videoId: string): [playing: boolean, play: () => void] {
  const shared = useContext(ActiveVideoContext);
  const [alone, setAlone] = useState(false);
  if (shared) return [shared.activeId === videoId, () => shared.play(videoId)];
  return [alone, () => setAlone(true)];
}
