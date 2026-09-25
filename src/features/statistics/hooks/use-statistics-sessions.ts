"use client";

import { useMemo } from "react";

import { uniqueSessions } from "../lib/exercise-progress";

import type { WorkoutSession } from "@/shared/lib/workout-session/types/workout-session";

import { useWorkoutSessions } from "@/features/workout-session/model/use-workout-sessions";
import { useSession } from "@/features/auth/lib/auth-client";

export interface StatisticsSessions {
  /** One copy per workout: the sessions of the account and the ones of this device not uploaded yet (guest: device only) */
  sessions: WorkoutSession[];
  isLoading: boolean;
  /** The sessions could not be read and nothing is shown yet */
  isError: boolean;
  refetch: () => void;
}

/**
 * The sessions every statistic is computed from (overview and per-exercise charts share the query).
 *
 * Loading lasts until the auth session is known: before that the query runs in guest mode (this device only), which
 * showed a signed-in user the "no session yet" screen, or partial numbers, until the account's sessions arrived.
 */
export function useStatisticsSessions(): StatisticsSessions {
  const { isPending: isAuthPending } = useSession();
  const query = useWorkoutSessions();
  const { data, refetch } = query;
  const sessions = useMemo(() => uniqueSessions(data ?? []), [data]);

  return {
    sessions,
    isLoading: isAuthPending || query.isPending,
    isError: !isAuthPending && query.isError && !data,
    refetch: () => void refetch(),
  };
}
