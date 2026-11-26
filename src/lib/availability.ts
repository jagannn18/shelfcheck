/**
 * Turning the database into the view a shopper sees.
 *
 * All judgement lives in stock.ts and all wording in copy.ts; this module only
 * fetches rows and hands them over. Keeping it that thin is what lets the rules
 * be tested without a database.
 */

import { prisma } from "@/lib/prisma";
import { boundingBox, haversineKm, roundKm } from "@/lib/geo";
import {
  assessStock,
  groupByStore,
  pickBestBet,
  type Assessment,
  type AvailabilityRow,
  type ReportSource,
  type ReportStatus,
  type StockReport,
} from "@/lib/stock";
import { STATUS_LABEL, describeAssessment, describeBestBet } from "@/lib/copy";
import type { AvailabilityQuery } from "@/lib/validation";
import type {
  AvailabilityView,
  BrandSummary,
  GenericSummary,
  StockItem,
  StoreSummary,
} from "@/types";

/**
 * How far back to read reports. Beyond the freshness window these only power
 * the "last report said..." line, so a couple of days is plenty and keeps the
 * query bounded.
 */
const LOOKBACK_MINUTES = 60 * 48;

const PRESCRIPTION_SCHEDULES = new Set(["H", "H1", "X"]);

export function requiresPrescription(scheduleClass: string): boolean {
  return PRESCRIPTION_SCHEDULES.has(scheduleClass);
}

function toGenericSummary(generic: {
  id: string;
  name: string;
  strengthLabel: string;
  form: string;
  scheduleClass: string;
  brands: { id: string; name: string; manufacturer: string | null }[];
}): GenericSummary {
  return {
    id: generic.id,
    name: generic.name,
    strengthLabel: generic.strengthLabel,
    form: generic.form,
    scheduleClass: generic.scheduleClass,
    requiresPrescription: requiresPrescription(generic.scheduleClass),
    brands: generic.brands.map((brand) => ({
      id: brand.id,
      name: brand.name,
      manufacturer: brand.manufacturer,
    })),
  };
}

export function toStockItem(brand: BrandSummary, assessment: Assessment): StockItem {
  return {
    brand,
    confidence: assessment.confidence,
    label: STATUS_LABEL[assessment.confidence],
    detail: describeAssessment(assessment),
    lastReportAt: assessment.lastReportAt?.toISOString() ?? null,
    freshReportCount: assessment.freshReportCount,
  };
}

const keyFor = (storeId: string, brandId: string): string => `${storeId}|${brandId}`;

export async function searchGenerics(query: string, limit = 8): Promise<GenericSummary[]> {
  // `contains` compiles to LIKE '%q%', which cannot use the btree index on
  // searchText. That is fine for a catalogue of this size; a national one
  // would want a pg_trgm GIN index or a proper full-text column.
  const generics = await prisma.generic.findMany({
    where: { searchText: { contains: query } },
    include: { brands: { orderBy: { name: "asc" } } },
    orderBy: { name: "asc" },
    take: limit,
  });

  return generics.map(toGenericSummary);
}

export async function getAvailability(
  params: AvailabilityQuery,
): Promise<AvailabilityView | null> {
  const generic = await prisma.generic.findUnique({
    where: { id: params.genericId },
    include: { brands: { orderBy: { name: "asc" } } },
  });
  if (generic === null) return null;

  const genericSummary = toGenericSummary(generic);
  const origin = { lat: params.lat, lng: params.lng };
  const box = boundingBox(origin, params.radiusKm);

  // Bounding box in SQL, exact circle in memory. See the note in geo.ts.
  const candidates = await prisma.store.findMany({
    where: {
      isActive: true,
      lat: { gte: box.minLat, lte: box.maxLat },
      lng: { gte: box.minLng, lte: box.maxLng },
    },
  });

  const stores = candidates
    .map((store) => ({
      summary: {
        id: store.id,
        name: store.name,
        area: store.area,
        city: store.city,
        phone: store.phone,
        isVerified: store.isVerified,
      } satisfies StoreSummary,
      distanceKm: roundKm(haversineKm(origin, { lat: store.lat, lng: store.lng })),
    }))
    .filter((store) => store.distanceKm <= params.radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm);

  const requestedBrand =
    params.brandId === null
      ? null
      : (genericSummary.brands.find((brand) => brand.id === params.brandId) ?? null);

  // A brandId that does not belong to this generic is treated as no preference.
  const requestedBrandId = requestedBrand?.id ?? null;

  if (stores.length === 0 || genericSummary.brands.length === 0) {
    const noStores = stores.length === 0;
    return {
      generic: genericSummary,
      requestedBrandId,
      radiusKm: params.radiusKm,
      storeCount: stores.length,
      bestBet: {
        kind: "NONE",
        store: null,
        distanceKm: null,
        headline: noStores ? "No pharmacies listed nearby" : "No brands listed yet",
        detail: noStores
          ? "ShelfCheck has no pharmacies within this radius yet. Try a wider radius, or add a store you know."
          : "This medicine has no brands in the catalogue yet, so there is nothing to report against.",
      },
      shelves: [],
    };
  }

  const reports = await prisma.stockReport.findMany({
    where: {
      storeId: { in: stores.map((store) => store.summary.id) },
      brandId: { in: genericSummary.brands.map((brand) => brand.id) },
      createdAt: { gte: new Date(Date.now() - LOOKBACK_MINUTES * 60_000) },
    },
    select: {
      storeId: true,
      brandId: true,
      status: true,
      source: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });

  const byPair = new Map<string, StockReport[]>();
  for (const report of reports) {
    const key = keyFor(report.storeId, report.brandId);
    const bucket = byPair.get(key);
    const entry: StockReport = {
      status: report.status as ReportStatus,
      source: report.source as ReportSource,
      createdAt: report.createdAt,
    };
    if (bucket) bucket.push(entry);
    else byPair.set(key, [entry]);
  }

  const now = new Date();
  const rows: AvailabilityRow<StoreSummary, BrandSummary>[] = [];
  for (const store of stores) {
    for (const brand of genericSummary.brands) {
      rows.push({
        store: store.summary,
        brand,
        distanceKm: store.distanceKm,
        assessment: assessStock(byPair.get(keyFor(store.summary.id, brand.id)) ?? [], now),
      });
    }
  }

  const visibleRows =
    requestedBrandId === null
      ? rows
      : rows.filter((row) => row.brand.id === requestedBrandId);

  // The best bet always considers every brand, so an alternative can be offered
  // even while the shelves below are filtered to the brand the shopper asked for.
  const best = pickBestBet(rows, requestedBrandId);

  const shelves = groupByStore(visibleRows).map((shelf) => ({
    store: shelf.store,
    distanceKm: shelf.distanceKm,
    items: shelf.items.map((item) => toStockItem(item.brand, item.assessment)),
  }));

  const nearest = stores[0];

  const bestBet: AvailabilityView["bestBet"] =
    best.kind === "NONE"
      ? {
          kind: "NONE",
          store: nearest?.summary ?? null,
          distanceKm: nearest?.distanceKm ?? null,
          headline: "No recent in-stock report nearby",
          detail:
            "Call before you walk over. Stock may have changed since the last report, and an unreported shelf is not an empty one.",
        }
      : {
          kind: best.kind,
          store: best.row.store,
          distanceKm: best.row.distanceKm,
          headline: `${best.row.store.name}, ${best.row.distanceKm} km away`,
          detail: describeBestBet(
            best.row.assessment,
            best.row.brand.name,
            best.kind === "ALTERNATIVE",
            requestedBrand?.name ?? null,
            params.radiusKm,
          ),
        };

  return {
    generic: genericSummary,
    requestedBrandId,
    radiusKm: params.radiusKm,
    storeCount: stores.length,
    bestBet,
    shelves,
  };
}

/** Recompute one brand at one store, used to answer a report immediately. */
export async function getStockItem(
  storeId: string,
  brand: BrandSummary,
): Promise<StockItem> {
  const reports = await prisma.stockReport.findMany({
    where: {
      storeId,
      brandId: brand.id,
      createdAt: { gte: new Date(Date.now() - LOOKBACK_MINUTES * 60_000) },
    },
    select: { status: true, source: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });

  const assessment = assessStock(
    reports.map((report) => ({
      status: report.status as ReportStatus,
      source: report.source as ReportSource,
      createdAt: report.createdAt,
    })),
    new Date(),
  );

  return toStockItem(brand, assessment);
}
