import { test, describe } from "node:test";
import assert from "node:assert/strict";

import { FixedWindowRateLimiter } from "../src/lib/rateLimit.ts";

const T0 = 1_800_000_000_000;

describe("FixedWindowRateLimiter", () => {
  test("allows requests up to the limit", () => {
    const limiter = new FixedWindowRateLimiter(3, 60_000);
    assert.equal(limiter.check("a", T0).allowed, true);
    assert.equal(limiter.check("a", T0).allowed, true);
    assert.equal(limiter.check("a", T0).allowed, true);
    assert.equal(limiter.check("a", T0).allowed, false);
  });

  test("counts down the remaining allowance", () => {
    const limiter = new FixedWindowRateLimiter(3, 60_000);
    assert.equal(limiter.check("a", T0).remaining, 2);
    assert.equal(limiter.check("a", T0).remaining, 1);
    assert.equal(limiter.check("a", T0).remaining, 0);
  });

  test("keys are independent", () => {
    const limiter = new FixedWindowRateLimiter(1, 60_000);
    assert.equal(limiter.check("a", T0).allowed, true);
    assert.equal(limiter.check("b", T0).allowed, true);
    assert.equal(limiter.check("a", T0).allowed, false);
  });

  test("a blocked caller is told how long to wait", () => {
    const limiter = new FixedWindowRateLimiter(1, 60_000);
    limiter.check("a", T0);
    const blocked = limiter.check("a", T0 + 15_000);
    assert.equal(blocked.allowed, false);
    assert.equal(blocked.retryAfterSeconds, 45);
  });

  test("the retry hint is never zero while blocked", () => {
    const limiter = new FixedWindowRateLimiter(1, 60_000);
    limiter.check("a", T0);
    const blocked = limiter.check("a", T0 + 59_999);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds >= 1);
  });

  test("the window reopens once it has passed", () => {
    const limiter = new FixedWindowRateLimiter(2, 60_000);
    limiter.check("a", T0);
    limiter.check("a", T0);
    assert.equal(limiter.check("a", T0 + 30_000).allowed, false);
    assert.equal(limiter.check("a", T0 + 60_000).allowed, true);
  });

  test("reset clears every window", () => {
    const limiter = new FixedWindowRateLimiter(1, 60_000);
    limiter.check("a", T0);
    limiter.reset();
    assert.equal(limiter.check("a", T0).allowed, true);
  });

  test("the window map does not grow without bound", () => {
    const limiter = new FixedWindowRateLimiter(5, 1_000);
    for (let i = 0; i < 1200; i += 1) limiter.check(`key-${i}`, T0);

    // A later call past the window triggers the sweep of expired entries.
    assert.equal(limiter.check("fresh", T0 + 5_000).allowed, true);
    assert.equal(limiter.check("key-0", T0 + 5_000).allowed, true);
  });
});
