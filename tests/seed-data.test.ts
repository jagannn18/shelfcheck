import { test, describe } from "node:test";
import assert from "node:assert/strict";

import {
  CENTRE,
  FRESH_WINDOW_MINUTES as SEED_FRESH_WINDOW_MINUTES,
  GENERICS,
  KM_LAT,
  KM_LNG,
  REPORTS,
  STORES,
  buildSearchText,
} from "../prisma/seed-data.ts";
import { haversineKm, roundKm } from "../src/lib/geo.ts";
import {
  FRESH_WINDOW_MINUTES,
  assessStock,
  type StockReport,
} from "../src/lib/stock.ts";

const brandKeys = new Set(GENERICS.flatMap((generic) => generic.brands.map((b) => b.key)));
const storeKeys = new Set(STORES.map((store) => store.key));

describe("seed integrity", () => {
  test("the seeder's freshness window matches the engine's", () => {
    // seed-data.ts is kept import-free, so it restates this constant rather
    // than importing it. This assert is what stops the two drifting apart.
    assert.equal(SEED_FRESH_WINDOW_MINUTES, FRESH_WINDOW_MINUTES);
  });

  test("store keys are unique", () => {
    assert.equal(storeKeys.size, STORES.length);
  });

  test("brand keys are unique across every generic", () => {
    const all = GENERICS.flatMap((generic) => generic.brands.map((b) => b.key));
    assert.equal(new Set(all).size, all.length);
  });

  test("brand names are unique, so the seeder can map them back to ids", () => {
    const names = GENERICS.flatMap((generic) => generic.brands.map((b) => b.name));
    assert.equal(new Set(names).size, names.length);
  });

  test("generics are unique on name, strength and form", () => {
    const keys = GENERICS.map((g) => `${g.name}|${g.strengthLabel}|${g.form}`);
    assert.equal(new Set(keys).size, keys.length, "would violate the unique index");
  });

  test("every report points at a store and brand that exist", () => {
    for (const [storeKey, brandKey] of REPORTS) {
      assert.ok(storeKeys.has(storeKey), `unknown store: ${storeKey}`);
      assert.ok(brandKeys.has(brandKey), `unknown brand: ${brandKey}`);
    }
  });

  test("phone numbers are in the placeholder range, never a real subscriber", () => {
    for (const store of STORES) {
      assert.match(store.phone, /^\+9190000000\d{2}$/, store.name);
    }
  });

  test("every generic has at least one brand", () => {
    for (const generic of GENERICS) {
      assert.ok(generic.brands.length >= 1, generic.name);
    }
  });

  test("prescription medicines are marked with a real schedule", () => {
    for (const generic of GENERICS) {
      assert.ok(["OTC", "H", "H1", "X"].includes(generic.scheduleClass), generic.name);
    }
  });
});

describe("seed geography", () => {
  test("every pharmacy lands within 5 km of the centre", () => {
    for (const store of STORES) {
      const point = {
        lat: CENTRE.lat + store.northKm * KM_LAT,
        lng: CENTRE.lng + store.eastKm * KM_LNG,
      };
      assert.ok(haversineKm(CENTRE, point) <= 5, store.name);
    }
  });

  test("the offsets produce the distances they claim", () => {
    for (const store of STORES) {
      const point = {
        lat: CENTRE.lat + store.northKm * KM_LAT,
        lng: CENTRE.lng + store.eastKm * KM_LNG,
      };
      const expected = Math.hypot(store.northKm, store.eastKm);
      const actual = haversineKm(CENTRE, point);
      assert.ok(
        Math.abs(actual - expected) < 0.05,
        `${store.name}: expected ~${expected} km, got ${actual}`,
      );
    }
  });

  test("the default 3 km radius covers several pharmacies but not all of them", () => {
    const within = STORES.filter(
      (store) => roundKm(Math.hypot(store.northKm, store.eastKm)) <= 3,
    );
    assert.ok(within.length >= 4, "a first search should not look empty");
    assert.ok(within.length < STORES.length, "widening the radius should reveal more");
  });
});

describe("seed coverage", () => {
  test("search text matches the salt, the strength and each brand", () => {
    for (const generic of GENERICS) {
      const haystack = buildSearchText(generic);
      assert.ok(haystack.includes(generic.name.toLowerCase()), generic.name);
      assert.ok(haystack.includes(generic.strengthLabel.toLowerCase()), generic.name);
      for (const brand of generic.brands) {
        assert.ok(haystack.includes(brand.name.toLowerCase()), brand.name);
      }
      assert.equal(haystack, haystack.toLowerCase(), "must be lowercase to match queries");
    }
  });

  test("the seeded reports produce every status a shopper can see", () => {
    const now = new Date();
    const byPair = new Map<string, StockReport[]>();

    for (const [storeKey, brandKey, minutesAgo, status, source] of REPORTS) {
      const key = `${storeKey}|${brandKey}`;
      const entry: StockReport = {
        status,
        source,
        createdAt: new Date(now.getTime() - minutesAgo * 60_000),
      };
      const bucket = byPair.get(key);
      if (bucket) bucket.push(entry);
      else byPair.set(key, [entry]);
    }

    const seen = new Set<string>();
    for (const reports of byPair.values()) {
      seen.add(assessStock(reports, now).confidence);
    }
    // Pairs with no reports at all supply UNKNOWN.
    seen.add(assessStock([], now).confidence);

    for (const expected of [
      "LIKELY_IN",
      "REPORTED_IN",
      "DISPUTED",
      "STALE",
      "UNKNOWN",
      "REPORTED_OUT",
      "LIKELY_OUT",
    ]) {
      assert.ok(seen.has(expected), `no seeded pair demonstrates ${expected}`);
    }
  });

  test("at least one pair is confirmed by the store rather than by shoppers", () => {
    const authoritative = REPORTS.filter(([, , , , source]) => source !== "SHOPPER");
    assert.ok(authoritative.length >= 2);
  });

  test("some pairs are left unreported, so UNKNOWN appears in the UI", () => {
    const reported = new Set(REPORTS.map(([storeKey, brandKey]) => `${storeKey}|${brandKey}`));
    const possible = STORES.length * [...brandKeys].length;
    assert.ok(reported.size < possible, "every shelf is reported, which is unrealistic");
  });
});
