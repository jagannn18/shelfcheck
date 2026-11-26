import { test, describe } from "node:test";
import assert from "node:assert/strict";

import {
  boundingBox,
  haversineKm,
  isValidLatitude,
  isValidLongitude,
  roundKm,
} from "../src/lib/geo.ts";

// Two well-separated Indian cities, used as a sanity anchor for the formula.
const BENGALURU = { lat: 12.9716, lng: 77.5946 };
const MYSURU = { lat: 12.2958, lng: 76.6394 };
const INDIRANAGAR = { lat: 12.9784, lng: 77.6408 };

describe("haversineKm", () => {
  test("a point is zero distance from itself", () => {
    assert.equal(haversineKm(BENGALURU, BENGALURU), 0);
  });

  test("Bengaluru to Mysuru is about 125 km", () => {
    const km = haversineKm(BENGALURU, MYSURU);
    assert.ok(km > 120 && km < 130, `expected ~125 km, got ${km}`);
  });

  test("a neighbourhood hop is a few kilometres", () => {
    const km = haversineKm(BENGALURU, INDIRANAGAR);
    assert.ok(km > 4 && km < 6, `expected ~5 km, got ${km}`);
  });

  test("distance is symmetric", () => {
    assert.equal(
      haversineKm(BENGALURU, MYSURU).toFixed(9),
      haversineKm(MYSURU, BENGALURU).toFixed(9),
    );
  });

  test("one degree of latitude is about 111 km anywhere", () => {
    const km = haversineKm({ lat: 0, lng: 0 }, { lat: 1, lng: 0 });
    assert.ok(km > 110 && km < 112, `expected ~111 km, got ${km}`);
  });

  test("antipodal points do not break the square root", () => {
    const km = haversineKm({ lat: 0, lng: 0 }, { lat: 0, lng: 180 });
    assert.ok(Number.isFinite(km));
    assert.ok(km > 20_000 && km < 20_040, `expected half the circumference, got ${km}`);
  });

  test("crossing the date line is measured the short way", () => {
    const km = haversineKm({ lat: 0, lng: 179.5 }, { lat: 0, lng: -179.5 });
    assert.ok(km > 110 && km < 112, `expected ~111 km, got ${km}`);
  });
});

describe("boundingBox", () => {
  test("contains every point inside the radius", () => {
    const radiusKm = 3;
    const box = boundingBox(BENGALURU, radiusKm);

    // Walk the compass and check the box swallows each point on the circle.
    for (let bearing = 0; bearing < 360; bearing += 15) {
      const radians = (bearing * Math.PI) / 180;
      const latOffset = (radiusKm / 111.32) * Math.cos(radians);
      const lngOffset =
        (radiusKm / (111.32 * Math.cos((BENGALURU.lat * Math.PI) / 180))) *
        Math.sin(radians);

      const point = { lat: BENGALURU.lat + latOffset, lng: BENGALURU.lng + lngOffset };
      assert.ok(
        point.lat >= box.minLat &&
          point.lat <= box.maxLat &&
          point.lng >= box.minLng &&
          point.lng <= box.maxLng,
        `bearing ${bearing} fell outside the box`,
      );
    }
  });

  test("is wider in longitude than latitude away from the equator", () => {
    const box = boundingBox(BENGALURU, 5);
    const latSpan = box.maxLat - box.minLat;
    const lngSpan = box.maxLng - box.minLng;
    assert.ok(lngSpan > latSpan);
  });

  test("stays within valid coordinates near a pole", () => {
    const box = boundingBox({ lat: 89.9, lng: 0 }, 50);
    assert.ok(box.maxLat <= 90);
    assert.ok(box.minLng >= -180);
    assert.ok(box.maxLng <= 180);
    assert.ok(Number.isFinite(box.minLng) && Number.isFinite(box.maxLng));
  });

  test("a bigger radius makes a bigger box", () => {
    const small = boundingBox(BENGALURU, 1);
    const large = boundingBox(BENGALURU, 10);
    assert.ok(large.maxLat > small.maxLat);
    assert.ok(large.minLat < small.minLat);
  });
});

describe("roundKm", () => {
  test("rounds to one decimal", () => {
    assert.equal(roundKm(1.2345), 1.2);
    assert.equal(roundKm(0.449), 0.4);
    assert.equal(roundKm(2.55), 2.6);
    assert.equal(roundKm(0), 0);
  });
});

describe("coordinate validation", () => {
  test("accepts real coordinates", () => {
    assert.equal(isValidLatitude(12.9716), true);
    assert.equal(isValidLongitude(77.5946), true);
    assert.equal(isValidLatitude(-90), true);
    assert.equal(isValidLongitude(180), true);
  });

  test("rejects out-of-range and non-finite values", () => {
    assert.equal(isValidLatitude(90.1), false);
    assert.equal(isValidLongitude(-180.1), false);
    assert.equal(isValidLatitude(Number.NaN), false);
    assert.equal(isValidLongitude(Number.POSITIVE_INFINITY), false);
  });
});
