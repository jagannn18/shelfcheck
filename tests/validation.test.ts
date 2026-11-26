import { test, describe } from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_RADIUS_KM,
  MAX_RADIUS_KM,
  normaliseQuery,
  parseAvailabilityQuery,
  parseReportBody,
  parseSearchQuery,
} from "../src/lib/validation.ts";

const query = (search: string): URLSearchParams => new URLSearchParams(search);

describe("normaliseQuery", () => {
  test("trims, lowercases and collapses whitespace", () => {
    assert.equal(normaliseQuery("  Paracetamol   650  MG "), "paracetamol 650 mg");
  });

  test("caps absurdly long input", () => {
    assert.equal(normaliseQuery("a".repeat(500)).length, 60);
  });
});

describe("parseSearchQuery", () => {
  test("accepts a real search", () => {
    const result = parseSearchQuery("Paracetamol");
    assert.equal(result.ok, true);
    assert.equal(result.ok && result.value, "paracetamol");
  });

  test("rejects a missing parameter with a usable message", () => {
    const result = parseSearchQuery(null);
    assert.equal(result.ok, false);
    assert.match(result.ok === false ? result.error : "", /q=/);
  });

  test("rejects a single character", () => {
    assert.equal(parseSearchQuery("p").ok, false);
    assert.equal(parseSearchQuery("   ").ok, false);
  });
});

describe("parseAvailabilityQuery", () => {
  test("parses a full query", () => {
    const result = parseAvailabilityQuery(
      query("genericId=gen_1&brandId=brand_1&lat=12.9716&lng=77.5946&radiusKm=5"),
    );
    assert.equal(result.ok, true);
    assert.deepEqual(result.ok && result.value, {
      genericId: "gen_1",
      brandId: "brand_1",
      lat: 12.9716,
      lng: 77.5946,
      radiusKm: 5,
    });
  });

  test("brandId is optional and empty means no preference", () => {
    const result = parseAvailabilityQuery(query("genericId=gen_1&lat=12.9&lng=77.5"));
    assert.equal(result.ok && result.value.brandId, null);

    const blank = parseAvailabilityQuery(query("genericId=gen_1&brandId=&lat=12.9&lng=77.5"));
    assert.equal(blank.ok && blank.value.brandId, null);
  });

  test("radius falls back to the default", () => {
    const result = parseAvailabilityQuery(query("genericId=gen_1&lat=12.9&lng=77.5"));
    assert.equal(result.ok && result.value.radiusKm, DEFAULT_RADIUS_KM);
  });

  test("requires a generic", () => {
    const result = parseAvailabilityQuery(query("lat=12.9&lng=77.5"));
    assert.equal(result.ok, false);
    assert.match(result.ok === false ? result.error : "", /genericId/);
  });

  test("requires coordinates and explains which one is wrong", () => {
    assert.match(
      (() => {
        const r = parseAvailabilityQuery(query("genericId=g&lng=77.5"));
        return r.ok === false ? r.error : "";
      })(),
      /lat/,
    );

    assert.match(
      (() => {
        const r = parseAvailabilityQuery(query("genericId=g&lat=12.9"));
        return r.ok === false ? r.error : "";
      })(),
      /lng/,
    );
  });

  test("rejects coordinates that are not numbers or not on Earth", () => {
    assert.equal(parseAvailabilityQuery(query("genericId=g&lat=abc&lng=77")).ok, false);
    assert.equal(parseAvailabilityQuery(query("genericId=g&lat=91&lng=77")).ok, false);
    assert.equal(parseAvailabilityQuery(query("genericId=g&lat=12&lng=181")).ok, false);
  });

  test("caps the radius so one request cannot scan a whole state", () => {
    const tooBig = parseAvailabilityQuery(
      query(`genericId=g&lat=12.9&lng=77.5&radiusKm=${MAX_RADIUS_KM + 1}`),
    );
    assert.equal(tooBig.ok, false);
    assert.match(tooBig.ok === false ? tooBig.error : "", new RegExp(String(MAX_RADIUS_KM)));

    assert.equal(parseAvailabilityQuery(query("genericId=g&lat=12.9&lng=77.5&radiusKm=0")).ok, false);
    assert.equal(parseAvailabilityQuery(query("genericId=g&lat=12.9&lng=77.5&radiusKm=-2")).ok, false);
  });

  test("latitude zero is a real coordinate, not a missing one", () => {
    const result = parseAvailabilityQuery(query("genericId=g&lat=0&lng=0"));
    assert.equal(result.ok, true);
    assert.equal(result.ok && result.value.lat, 0);
  });
});

describe("parseReportBody", () => {
  test("accepts a valid report", () => {
    const result = parseReportBody({
      storeId: "store_1",
      brandId: "brand_1",
      status: "IN_STOCK",
    });
    assert.equal(result.ok, true);
    assert.deepEqual(result.ok && result.value, {
      storeId: "store_1",
      brandId: "brand_1",
      status: "IN_STOCK",
    });
  });

  test("rejects anything that is not a JSON object", () => {
    assert.equal(parseReportBody(null).ok, false);
    assert.equal(parseReportBody("IN_STOCK").ok, false);
    assert.equal(parseReportBody([{ storeId: "s" }]).ok, false);
    assert.equal(parseReportBody(42).ok, false);
  });

  test("requires both ids", () => {
    assert.equal(parseReportBody({ brandId: "b", status: "IN_STOCK" }).ok, false);
    assert.equal(parseReportBody({ storeId: "", brandId: "b", status: "IN_STOCK" }).ok, false);
    assert.equal(parseReportBody({ storeId: "s", status: "IN_STOCK" }).ok, false);
  });

  test("only the two known statuses are allowed", () => {
    assert.equal(parseReportBody({ storeId: "s", brandId: "b", status: "MAYBE" }).ok, false);
    assert.equal(parseReportBody({ storeId: "s", brandId: "b", status: "in_stock" }).ok, false);
    assert.equal(parseReportBody({ storeId: "s", brandId: "b" }).ok, false);
  });

  test("ignores extra fields rather than trusting them", () => {
    const result = parseReportBody({
      storeId: "s",
      brandId: "b",
      status: "OUT_OF_STOCK",
      source: "STORE_FEED",
      reporterHash: "pretend-i-am-staff",
    });
    assert.equal(result.ok, true);
    assert.deepEqual(Object.keys(result.ok ? result.value : {}).sort(), [
      "brandId",
      "status",
      "storeId",
    ]);
  });

  test("trims surrounding whitespace on ids", () => {
    const result = parseReportBody({ storeId: " s ", brandId: " b ", status: "IN_STOCK" });
    assert.equal(result.ok && result.value.storeId, "s");
    assert.equal(result.ok && result.value.brandId, "b");
  });
});
