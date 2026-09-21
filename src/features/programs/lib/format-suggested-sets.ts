interface SuggestedSetLike {
  types: string[];
  valuesInt: number[];
  valuesSec: number[];
}

const formatDuration = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes === 0) return `${rest} s`;
  return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} s`;
};

/**
 * Short prescription of an exercise: "4 × 10", "3 × 8-10" when sets differ, "4 × 2 min 30 s" for timed sets.
 * Returns null when the sets hold no target value.
 */
export function formatSuggestedSets(sets: SuggestedSetLike[]): string | null {
  if (sets.length === 0) return null;

  const targets = sets.map((set) => {
    const timeIndex = set.types.indexOf("TIME");
    if (timeIndex !== -1) return { seconds: (set.valuesInt[timeIndex] ?? 0) * 60 + (set.valuesSec[timeIndex] ?? 0) };
    const repsIndex = set.types.indexOf("REPS");
    return { reps: repsIndex === -1 ? 0 : (set.valuesInt[repsIndex] ?? 0) };
  });

  const seconds = targets.map((target) => target.seconds ?? 0).filter((value) => value > 0);
  if (seconds.length === sets.length) {
    const [min, max] = [Math.min(...seconds), Math.max(...seconds)];
    return `${sets.length} × ${min === max ? formatDuration(min) : `${formatDuration(min)} - ${formatDuration(max)}`}`;
  }

  const reps = targets.map((target) => target.reps ?? 0).filter((value) => value > 0);
  if (reps.length === 0) return null;
  const [min, max] = [Math.min(...reps), Math.max(...reps)];
  return `${sets.length} × ${min === max ? min : `${min}-${max}`}`;
}
