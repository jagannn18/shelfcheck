/**
 * Request parsing for the public API.
 *
 * Hand-rolled rather than schema-library based, for two reasons: the surface is
 * three endpoints, and every rule here is one we want to unit test and state
 * plainly in an error message. Leaf module, so the tests run with no install.
 */

export type ParseResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const pass = <T,>(value: T): { ok: true; value: T } => ({ ok: true, value });

export const MIN_QUERY_LENGTH = 2;
export const MAX_QUERY_LENGTH = 60;
export const MAX_RADIUS_KM = 15;
export const DEFAULT_RADIUS_KM = 3;

/** Search terms are matched as lowercase substrings, so normalise aggressively. */
export function normaliseQuery(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, " ").slice(0, MAX_QUERY_LENGTH);
}

export function parseSearchQuery(raw: string | null): ParseResult<string> {
  if (raw === null) return fail("Add a q parameter, for example ?q=paracetamol");

  const query = normaliseQuery(raw);
  if (query.length < MIN_QUERY_LENGTH) {
    return fail(`Search for at least ${MIN_QUERY_LENGTH} characters.`);
  }
  return pass(query);
}

export type AvailabilityQuery = {
  genericId: string;
  brandId: string | null;
  lat: number;
  lng: number;
  radiusKm: number;
};

function parseCoordinate(
  raw: string | null,
  name: string,
  limit: number,
): ParseResult<number> {
  if (raw === null || raw.trim() === "") return fail(`Add a ${name}.`);

  const value = Number(raw);
  if (!Number.isFinite(value)) return fail(`${name} must be a number.`);
  if (value < -limit || value > limit) {
    return fail(`${name} must be between -${limit} and ${limit}.`);
  }
  return pass(value);
}

export function parseAvailabilityQuery(
  params: URLSearchParams,
): ParseResult<AvailabilityQuery> {
  const genericId = (params.get("genericId") ?? "").trim();
  if (genericId === "") return fail("Add a genericId.");

  const lat = parseCoordinate(params.get("lat"), "lat", 90);
  if (!lat.ok) return lat;

  const lng = parseCoordinate(params.get("lng"), "lng", 180);
  if (!lng.ok) return lng;

  const rawRadius = params.get("radiusKm");
  let radiusKm = DEFAULT_RADIUS_KM;
  if (rawRadius !== null && rawRadius.trim() !== "") {
    const parsed = Number(rawRadius);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return fail("radiusKm must be a positive number.");
    }
    if (parsed > MAX_RADIUS_KM) {
      return fail(`radiusKm must be ${MAX_RADIUS_KM} or less.`);
    }
    radiusKm = parsed;
  }

  const brandIdRaw = (params.get("brandId") ?? "").trim();

  return pass({
    genericId,
    brandId: brandIdRaw === "" ? null : brandIdRaw,
    lat: lat.value,
    lng: lng.value,
    radiusKm,
  });
}

export type ReportBody = {
  storeId: string;
  brandId: string;
  status: "IN_STOCK" | "OUT_OF_STOCK";
};

export function parseReportBody(body: unknown): ParseResult<ReportBody> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return fail("Send a JSON object.");
  }

  const record = body as Record<string, unknown>;

  const storeId = record["storeId"];
  if (typeof storeId !== "string" || storeId.trim() === "") {
    return fail("storeId is required.");
  }

  const brandId = record["brandId"];
  if (typeof brandId !== "string" || brandId.trim() === "") {
    return fail("brandId is required.");
  }

  const status = record["status"];
  if (status !== "IN_STOCK" && status !== "OUT_OF_STOCK") {
    return fail("status must be IN_STOCK or OUT_OF_STOCK.");
  }

  return pass({ storeId: storeId.trim(), brandId: brandId.trim(), status });
}
