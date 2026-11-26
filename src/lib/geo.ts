/**
 * Distance helpers. Leaf module: no imports, no database.
 *
 * ShelfCheck deliberately avoids PostGIS. A city's worth of pharmacies is a
 * small table, so a bounding-box prefilter in SQL plus an exact haversine pass
 * in memory is fast enough and keeps the app deployable on any plain Postgres
 * (Neon, Supabase, RDS) with no extensions to install.
 */

const EARTH_RADIUS_KM = 6371.0088;

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;

export type Point = { lat: number; lng: number };

/** Great-circle distance in kilometres. */
export function haversineKm(a: Point, b: Point): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;

  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export type BoundingBox = {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
};

/**
 * A box that is guaranteed to contain every point within radiusKm.
 * Slightly generous by design: the exact haversine pass trims the corners.
 */
export function boundingBox(centre: Point, radiusKm: number): BoundingBox {
  const latDelta = radiusKm / 111.32;

  // Longitude degrees shrink towards the poles. Clamp the cosine so that a
  // centre near a pole widens the box instead of dividing by ~zero.
  const cos = Math.cos(toRadians(centre.lat));
  const lngDelta = radiusKm / (111.32 * Math.max(Math.abs(cos), 0.01));

  return {
    minLat: Math.max(-90, centre.lat - latDelta),
    maxLat: Math.min(90, centre.lat + latDelta),
    minLng: Math.max(-180, centre.lng - lngDelta),
    maxLng: Math.min(180, centre.lng + lngDelta),
  };
}

/** One decimal is all the precision a walking shopper needs. */
export function roundKm(km: number): number {
  return Math.round(km * 10) / 10;
}

export function isValidLatitude(value: number): boolean {
  return Number.isFinite(value) && value >= -90 && value <= 90;
}

export function isValidLongitude(value: number): boolean {
  return Number.isFinite(value) && value >= -180 && value <= 180;
}
