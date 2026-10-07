/**
 * Requests allowed per user and per hour on "What's in my fridge" (each one is a paid call to the AI). Kept in the
 * memory of the server instance: a best effort against a runaway loop or a script, not an exact quota (several
 * instances each keep their own count).
 */
export const FRIDGE_REQUESTS_PER_HOUR = 30;
const WINDOW_MS = 60 * 60 * 1000;
const MAX_TRACKED_USERS = 5000;

export class SlidingWindowLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number = WINDOW_MS,
  ) {}

  /** Records a request of `key` at `now` when it is allowed; false (nothing recorded) over the limit. */
  take(key: string, now: number = Date.now()): boolean {
    const recent = (this.hits.get(key) ?? []).filter((time) => now - time < this.windowMs);
    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    // The oldest users are forgotten first (Map keeps insertion order): the memory stays bounded
    this.hits.delete(key);
    this.hits.set(key, recent);
    if (this.hits.size > MAX_TRACKED_USERS) this.hits.delete(this.hits.keys().next().value as string);
    return true;
  }
}

export const fridgeLimiter = new SlidingWindowLimiter(FRIDGE_REQUESTS_PER_HOUR);
