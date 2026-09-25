interface TimeSetLike {
  types: readonly string[];
  // Local copies are JSON: a column left empty in the builder is a hole, read back as null
  valuesInt?: readonly (number | null)[] | null;
  valuesSec?: readonly (number | null)[] | null;
}

const safePart = (value: number | null | undefined) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0);

/**
 * Seconds held by the TIME column of a set, 0 when the set has no TIME column or no usable value.
 *
 * TIME is stored per column as minutes in valuesInt and seconds in valuesSec (workout-session-set.tsx, program generator,
 * HIIT timer), so 1:30 is [1]/[30] and a 60 s interval is [1]/[0]. Reading only valuesSec[0] turned 1:30 into 30 s and
 * dropped whole minutes. Older suggested sets keep the full duration in valuesSec with no minutes, which this also reads.
 */
export function timeSetSeconds(set: TimeSetLike): number {
  const timeIndex = set.types.indexOf("TIME");
  if (timeIndex === -1) return 0;
  return safePart(set.valuesInt?.[timeIndex]) * 60 + safePart(set.valuesSec?.[timeIndex]);
}
