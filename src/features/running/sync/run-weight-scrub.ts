/**
 * Body weight is health data. A run copies the profile weight at its start (config.weightKg, "profile") and the
 * calorie estimate repeats it (summary.calories.weightKg); the server also keeps it in the run_sessions.weightKg
 * column. When the runner withdraws the health-data consent of the fitness profile, every copy is removed:
 * - on the server, by the profile action (server/run-weight-privacy.ts, same rules in SQL), and at every later upload
 *   while the consent is withdrawn (a device that has not seen the withdrawal can never put the weight back);
 * - on each device, by the background services (service/local-weight-scrub.ts).
 * The calories already estimated (activeKcal, status) are kept: they describe the run, not the body. A later replay
 * of the log has no weight, so it shows the calories as unavailable ("no weight").
 *
 * Pure helpers on JSON values: anything that is not an object with a weight is returned as it is (same reference),
 * so callers can tell whether something changed.
 */

type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject => typeof value === "object" && value !== null && !Array.isArray(value);

const holds = (value: unknown) => value !== null && value !== undefined;

/** Config without weightKg / weightSource (both null: the config schema expects both keys). */
export function withoutConfigWeight<T>(config: T): T {
  if (!isObject(config) || (!holds(config.weightKg) && !holds(config.weightSource))) return config;
  return { ...config, weightKg: null, weightSource: null } as T;
}

/** Summary without calories.weightKg; the calorie estimate itself is kept. */
export function withoutSummaryWeight<T>(summary: T): T {
  if (!isObject(summary) || !isObject(summary.calories) || !holds(summary.calories.weightKg)) return summary;
  return { ...summary, calories: { ...summary.calories, weightKg: null } } as T;
}

/** True when a config or summary still holds a weight. */
export function holdsWeight(config: unknown, summary: unknown): boolean {
  return withoutConfigWeight(config) !== config || withoutSummaryWeight(summary) !== summary;
}

/** An upload (or a stored run) without any copy of the weight. */
export function withoutRunWeight<T extends { config: unknown; summary: unknown }>(run: T): T {
  const config = withoutConfigWeight(run.config);
  const summary = withoutSummaryWeight(run.summary);
  if (config === run.config && summary === run.summary) return run;
  return { ...run, config, summary };
}
