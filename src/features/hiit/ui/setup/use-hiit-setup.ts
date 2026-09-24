"use client";

import { useCallback, useEffect, useState } from "react";

import { getHiitStorage } from "../../service/hiit-storage";
import { isHiitMoveKey } from "../../model/hiit-moves";
import { initialSettings, randomSeed, timingMemoryOf } from "./setup-model";

import type { HiitSettings } from "../../model/types";
import type { HiitTimingMemory } from "./setup-model";

interface SetupState {
  settings: HiitSettings;
  /** HIIT timing to give back when the user returns from Tabata. */
  memory: HiitTimingMemory;
}

/** A change of the settings; `seed` feeds the move generator when the list has to change. */
export type SettingsChange = (settings: HiitSettings, seed: number, memory: HiitTimingMemory) => HiitSettings;

/**
 * Settings of the setup screen: opened from `preset` (the settings of a past session to repeat) or from the last stored
 * settings, then saved to localStorage after every change (the controller reads the same key for the cue toggles).
 * Client only: the screen renders it after its mounted guard, so localStorage is read in the initial state.
 */
export function useHiitSetup(preset: HiitSettings | null): { settings: HiitSettings; update(change: SettingsChange): void } {
  const [state, setState] = useState<SetupState>(() => {
    const stored = preset ?? getHiitStorage().readSettings({ isKnownMove: isHiitMoveKey });
    const settings = initialSettings(stored, randomSeed());
    return { settings, memory: timingMemoryOf(settings) };
  });

  useEffect(() => {
    getHiitStorage().writeSettings(state.settings);
  }, [state.settings]);

  const update = useCallback((change: SettingsChange) => {
    // Drawn outside the updater: React may call an updater twice in development, it must stay pure
    const seed = randomSeed();
    setState((current) => {
      const settings = change(current.settings, seed, current.memory);
      return settings === current.settings ? current : { settings, memory: timingMemoryOf(settings, current.memory) };
    });
  }, []);

  return { settings: state.settings, update };
}
