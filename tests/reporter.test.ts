import { test, describe } from "node:test";
import assert from "node:assert/strict";

import { clientIpFrom, reporterHash } from "../src/lib/reporter.ts";

const SALT = "test-salt-value";
const UA = "Mozilla/5.0 (Linux; Android 14)";

describe("reporterHash", () => {
  test("is stable for the same inputs", () => {
    assert.equal(reporterHash("1.2.3.4", UA, SALT), reporterHash("1.2.3.4", UA, SALT));
  });

  test("changes with the IP, the user agent, and the salt", () => {
    const base = reporterHash("1.2.3.4", UA, SALT);
    assert.notEqual(base, reporterHash("1.2.3.5", UA, SALT));
    assert.notEqual(base, reporterHash("1.2.3.4", "curl/8.0", SALT));
    assert.notEqual(base, reporterHash("1.2.3.4", UA, "a-different-salt"));
  });

  test("never contains the raw IP or user agent", () => {
    const hash = reporterHash("203.0.113.42", UA, SALT);
    assert.ok(!hash.includes("203.0.113.42"));
    assert.ok(!hash.includes("Android"));
    assert.match(hash, /^[0-9a-f]{32}$/);
  });

  test("refuses to run without a salt, rather than hashing predictably", () => {
    assert.throws(() => reporterHash("1.2.3.4", UA, ""), /REPORTER_SALT/);
    assert.throws(() => reporterHash("1.2.3.4", UA, "   "), /REPORTER_SALT/);
  });

  test("field boundaries are not ambiguous", () => {
    // Without a separator, ("ab","c") and ("a","bc") would collide.
    assert.notEqual(reporterHash("ab", "c", SALT), reporterHash("a", "bc", SALT));
  });
});

describe("clientIpFrom", () => {
  test("takes the leftmost entry of x-forwarded-for", () => {
    const headers = new Headers({ "x-forwarded-for": "203.0.113.1, 70.41.3.18, 150.172.238.178" });
    assert.equal(clientIpFrom(headers), "203.0.113.1");
  });

  test("tolerates whitespace", () => {
    assert.equal(clientIpFrom(new Headers({ "x-forwarded-for": "  203.0.113.1 , 70.41.3.18" })), "203.0.113.1");
  });

  test("falls back to x-real-ip", () => {
    assert.equal(clientIpFrom(new Headers({ "x-real-ip": "198.51.100.7" })), "198.51.100.7");
  });

  test("prefers x-forwarded-for when both are present", () => {
    const headers = new Headers({
      "x-forwarded-for": "203.0.113.1",
      "x-real-ip": "198.51.100.7",
    });
    assert.equal(clientIpFrom(headers), "203.0.113.1");
  });

  test("returns a usable constant when there is no proxy header", () => {
    assert.equal(clientIpFrom(new Headers()), "unknown");
    assert.equal(clientIpFrom(new Headers({ "x-forwarded-for": "" })), "unknown");
    assert.equal(clientIpFrom(new Headers({ "x-forwarded-for": "   " })), "unknown");
  });
});
