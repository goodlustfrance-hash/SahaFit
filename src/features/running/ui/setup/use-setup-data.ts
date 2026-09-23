"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { RunStorageError } from "../../storage/run-repository";
import { getRunRepository } from "../../service/run-storage";
import { sanitizeStoredStepLength } from "./step-calibration";
import { DEFAULT_SETUP_STATE, sanitizeSetupState } from "./setup-model";

import type { StoredStepLength } from "./step-calibration";
import type { RunSetupState } from "./setup-model";

import { getFitnessProfileAction } from "@/features/fitness-profile/model/fitness-profile.action";
import { useSession } from "@/features/auth/lib/auth-client";

/**
 * Data the setup screen needs besides the tracker: the weight of the signed-in user, the calibrated step length,
 * the saved setup preferences and whether the local storage works. Nothing here is logged.
 */

/** Meta keys of the IndexedDB repository. The step length is personal: one value per account (or for guest runs). */
export const SETUP_PREFS_META_KEY = "runSetupPrefs";
export const stepLengthMetaKey = (ownerId: string | null) => `stepLength:${ownerId ?? "guest"}`;

export interface SessionOwner {
  /** False while BetterAuth is still resolving the session. */
  known: boolean;
  ownerId: string | null;
}

export function useSessionOwner(): SessionOwner {
  const session = useSession();
  // The session is only known in the browser: treat the first render as unknown so server and client HTML match
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted || session.isPending) return { known: false, ownerId: null };
  return { known: true, ownerId: session.data?.user?.id ?? null };
}

export type WeightStatus = "loading" | "guest" | "missing" | "ready" | "cached" | "error";

/** Last weight read from the profile, kept on the device so that a run started offline still gets it. */
export const profileWeightMetaKey = (ownerId: string) => `profileWeight:${ownerId}`;
/** Past this delay the profile request is considered failed (the last known weight is used, if any). */
const PROFILE_TIMEOUT_MS = 6_000;

interface CachedWeight {
  weightKg: number | null;
  at: number;
}

const isWeight = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 30 && value <= 300;

async function readCachedWeight(ownerId: string): Promise<number | null> {
  try {
    const cached = await getRunRepository().getMeta<CachedWeight>(profileWeightMetaKey(ownerId));
    return cached && isWeight(cached.weightKg) ? cached.weightKg : null;
  } catch {
    return null;
  }
}

/**
 * Weight from the fitness profile, for signed-in users only. Never a default value: without a weight in the profile
 * the calories are not estimated. When the profile cannot be reached (offline), the last weight read from it on this
 * device is used ("cached").
 */
export function useProfileWeight(owner: SessionOwner): { status: WeightStatus; weightKg: number | null } {
  const [state, setState] = useState<{ ownerId: string; status: WeightStatus; weightKg: number | null } | null>(null);

  useEffect(() => {
    if (!owner.known || !owner.ownerId) return;
    let cancelled = false;
    const ownerId = owner.ownerId;
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), PROFILE_TIMEOUT_MS));

    const fallback = async () => {
      const cached = await readCachedWeight(ownerId);
      if (!cancelled) setState({ ownerId, status: cached === null ? "error" : "cached", weightKg: cached });
    };

    Promise.race([getFitnessProfileAction(), timeout])
      .then(async (result) => {
        if (cancelled) return;
        if (!result || result.serverError || !result.data) {
          await fallback();
          return;
        }
        const weightKg = isWeight(result.data.weightKg) ? result.data.weightKg : null;
        setState({ ownerId, status: weightKg === null ? "missing" : "ready", weightKg });
        const cached: CachedWeight = { weightKg, at: Date.now() };
        await getRunRepository()
          .setMeta(profileWeightMetaKey(ownerId), cached)
          .catch(() => undefined);
      })
      .catch(() => fallback());
    return () => {
      cancelled = true;
    };
  }, [owner.known, owner.ownerId]);

  if (!owner.known) return { status: "loading", weightKg: null };
  if (!owner.ownerId) return { status: "guest", weightKg: null };
  if (!state || state.ownerId !== owner.ownerId) return { status: "loading", weightKg: null };
  return { status: state.status, weightKg: state.weightKg };
}

export type LocalStorageStatus = "checking" | "ok" | "unavailable" | "error";

export interface SetupData {
  prefs: RunSetupState;
  setPrefs(update: (current: RunSetupState) => RunSetupState): void;
  prefsLoaded: boolean;
  stepLength: StoredStepLength | null;
  saveStepLength(value: StoredStepLength | null): Promise<boolean>;
  storage: LocalStorageStatus;
}

const PREFS_SAVE_DELAY_MS = 400;

/** Setup preferences, calibrated step length and local storage health, read from the run repository. */
export function useSetupData(owner: SessionOwner): SetupData {
  const [prefs, setPrefsState] = useState<RunSetupState>(DEFAULT_SETUP_STATE);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [stepLength, setStepLength] = useState<StoredStepLength | null>(null);
  const [storage, setStorage] = useState<LocalStorageStatus>("checking");
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touched = useRef(false);

  const onStorageError = (error: unknown) => {
    setStorage(error instanceof RunStorageError && (error.code === "unavailable" || error.code === "blocked") ? "unavailable" : "error");
  };

  useEffect(() => {
    let cancelled = false;
    getRunRepository()
      .getMeta<unknown>(SETUP_PREFS_META_KEY)
      .then((raw) => {
        if (cancelled) return;
        setStorage("ok");
        // Choices made before the read completed win over the stored ones
        if (!touched.current && raw !== null) setPrefsState(sanitizeSetupState(raw));
        setPrefsLoaded(true);
      })
      .catch((error) => {
        if (cancelled) return;
        onStorageError(error);
        setPrefsLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!owner.known) return;
    let cancelled = false;
    setStepLength(null);
    getRunRepository()
      .getMeta<unknown>(stepLengthMetaKey(owner.ownerId))
      .then((raw) => {
        if (!cancelled) setStepLength(sanitizeStoredStepLength(raw));
      })
      .catch((error) => {
        if (!cancelled) onStorageError(error);
      });
    return () => {
      cancelled = true;
    };
  }, [owner.known, owner.ownerId]);

  useEffect(
    () => () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    },
    [],
  );

  const setPrefs = useCallback((update: (current: RunSetupState) => RunSetupState) => {
    touched.current = true;
    setPrefsState((current) => {
      const next = update(current);
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        getRunRepository()
          .setMeta(SETUP_PREFS_META_KEY, next)
          .catch(() => undefined);
      }, PREFS_SAVE_DELAY_MS);
      return next;
    });
  }, []);

  const saveStepLength = useCallback(
    async (value: StoredStepLength | null) => {
      if (!owner.known) return false;
      try {
        await getRunRepository().setMeta(stepLengthMetaKey(owner.ownerId), value);
        setStepLength(value);
        return true;
      } catch (error) {
        onStorageError(error);
        return false;
      }
    },
    [owner.known, owner.ownerId],
  );

  return { prefs, setPrefs, prefsLoaded, stepLength, saveStepLength, storage };
}
