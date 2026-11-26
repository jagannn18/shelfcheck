/**
 * A small fixed-window rate limiter held in process memory.
 *
 * This is the blunt outer guard that stops one client hammering the API. The
 * meaningful anti-abuse rule is the per-person, per-brand, per-store cooldown
 * in stock.ts, which is enforced in the database.
 *
 * Limitation worth knowing before launch: process memory means each serverless
 * instance counts separately, so the effective limit is higher than the number
 * below. Swap the store for Redis or Upstash when traffic justifies it; the
 * interface here is deliberately small enough to make that a drop-in change.
 */

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

type Window = { count: number; resetAt: number };

export class FixedWindowRateLimiter {
  // Written as plain fields rather than constructor parameter properties,
  // because the project compiles under erasableSyntaxOnly so that Node can run
  // the TypeScript sources directly in tests.
  private readonly windows = new Map<string, Window>();
  private readonly limit: number;
  private readonly windowMs: number;

  constructor(limit: number, windowMs: number) {
    this.limit = limit;
    this.windowMs = windowMs;
  }

  check(key: string, now: number = Date.now()): RateLimitResult {
    this.sweep(now);

    const existing = this.windows.get(key);

    if (existing === undefined || now >= existing.resetAt) {
      this.windows.set(key, { count: 1, resetAt: now + this.windowMs });
      return { allowed: true, remaining: this.limit - 1, retryAfterSeconds: 0 };
    }

    if (existing.count >= this.limit) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      };
    }

    existing.count += 1;
    return {
      allowed: true,
      remaining: this.limit - existing.count,
      retryAfterSeconds: 0,
    };
  }

  /** Drop expired windows so the map cannot grow without bound. */
  private sweep(now: number): void {
    if (this.windows.size < 1000) return;
    for (const [key, window] of this.windows) {
      if (now >= window.resetAt) this.windows.delete(key);
    }
  }

  reset(): void {
    this.windows.clear();
  }
}

/** Reads are cheap; writes are the ones worth guarding. */
export const readLimiter = new FixedWindowRateLimiter(120, 60_000);
export const writeLimiter = new FixedWindowRateLimiter(20, 60_000);
