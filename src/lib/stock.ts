/**
 * The ShelfCheck stock engine.
 *
 * This module decides what a pile of crowd reports means, and it is deliberately
 * a leaf: no imports, no database, no framework. Everything here is a pure
 * function of (reports, now), which is why it can be tested exhaustively.
 *
 * The product promise is honesty rather than certainty. A shopper is better off
 * with "reports disagree, call first" than with a confident wrong answer, so the
 * rules below are biased towards admitting doubt.
 */

/** A report stops counting entirely after this long. */
export const FRESH_WINDOW_MINUTES = 360;

/** Weight at which a verdict is presented as "likely" rather than "reported". */
export const CONFIRMED_WEIGHT = 2;

/** One person may report the same brand at the same store this often. */
export const REPORT_COOLDOWN_MINUTES = 120;

/** Float comparison slack, so 0.6 + 0.6 + 0.8 behaves. */
const EPSILON = 1e-9;

export type ReportStatus = "IN_STOCK" | "OUT_OF_STOCK";

export type ReportSource = "SHOPPER" | "STAFF" | "STORE_FEED";

/**
 * How much one report counts. Staff can see the shelf and the back room, so a
 * single staff report is worth two shoppers. A feed from the store's own
 * inventory system is better still.
 */
export const SOURCE_WEIGHT: Record<ReportSource, number> = {
  SHOPPER: 1,
  STAFF: 2,
  STORE_FEED: 3,
};

export type StockReport = {
  status: ReportStatus;
  source: ReportSource;
  createdAt: Date;
};

export type Confidence =
  | "LIKELY_IN"
  | "REPORTED_IN"
  | "DISPUTED"
  | "STALE"
  | "UNKNOWN"
  | "REPORTED_OUT"
  | "LIKELY_OUT";

export type Assessment = {
  confidence: Confidence;
  /** Recency-weighted support for each side, rounded to 2dp. */
  inWeight: number;
  outWeight: number;
  freshInCount: number;
  freshOutCount: number;
  freshReportCount: number;
  totalReportCount: number;
  /** Newest report of any age. Null when nothing has ever been reported. */
  lastReportAt: Date | null;
  lastReportStatus: ReportStatus | null;
  ageMinutes: number | null;
  /** A fresh STAFF or STORE_FEED report backs the side that won. */
  staffBacked: boolean;
};

/** Sort order for "which store should I send this shopper to". Lower is better. */
export const CONFIDENCE_RANK: Record<Confidence, number> = {
  LIKELY_IN: 0,
  REPORTED_IN: 1,
  DISPUTED: 2,
  STALE: 3,
  UNKNOWN: 4,
  REPORTED_OUT: 5,
  LIKELY_OUT: 6,
};

/** Only these two are worth walking to without calling first. */
export function isWorthTheTrip(confidence: Confidence): boolean {
  return confidence === "LIKELY_IN" || confidence === "REPORTED_IN";
}

export function minutesBetween(from: Date, to: Date): number {
  return Math.max(0, Math.floor((to.getTime() - from.getTime()) / 60000));
}

/**
 * Stock changes through the day, so an older report says less about right now.
 * Deliberately a coarse step function: it is explainable to a shopper in one
 * sentence, which a smooth decay curve is not.
 */
export function recencyWeight(ageMinutes: number): number {
  if (ageMinutes < 0) return 0;
  if (ageMinutes < 60) return 1;
  if (ageMinutes < 180) return 0.6;
  if (ageMinutes <= FRESH_WINDOW_MINUTES) return 0.3;
  return 0;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function assessStock(
  reports: readonly StockReport[],
  now: Date,
): Assessment {
  const assessment: Assessment = {
    confidence: "UNKNOWN",
    inWeight: 0,
    outWeight: 0,
    freshInCount: 0,
    freshOutCount: 0,
    freshReportCount: 0,
    totalReportCount: reports.length,
    lastReportAt: null,
    lastReportStatus: null,
    ageMinutes: null,
    staffBacked: false,
  };

  if (reports.length === 0) return assessment;

  // Newest first. A fresh report is always newer than an expired one, so the
  // newest report overall is also the newest fresh report whenever one exists.
  const newestFirst = [...reports].sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
  );
  const [newest] = newestFirst;
  if (newest === undefined) return assessment;

  assessment.lastReportAt = newest.createdAt;
  assessment.lastReportStatus = newest.status;
  assessment.ageMinutes = minutesBetween(newest.createdAt, now);

  let inWeight = 0;
  let outWeight = 0;
  let staffIn = false;
  let staffOut = false;

  for (const report of newestFirst) {
    const weight =
      SOURCE_WEIGHT[report.source] *
      recencyWeight(minutesBetween(report.createdAt, now));
    if (weight === 0) continue;

    assessment.freshReportCount += 1;
    const authoritative = report.source !== "SHOPPER";

    if (report.status === "IN_STOCK") {
      inWeight += weight;
      assessment.freshInCount += 1;
      if (authoritative) staffIn = true;
    } else {
      outWeight += weight;
      assessment.freshOutCount += 1;
      if (authoritative) staffOut = true;
    }
  }

  assessment.inWeight = round2(inWeight);
  assessment.outWeight = round2(outWeight);

  if (assessment.freshReportCount === 0) {
    assessment.confidence = "STALE";
    return assessment;
  }

  const leaningIn = assessment.inWeight > assessment.outWeight;
  const majority = Math.max(assessment.inWeight, assessment.outWeight);
  const minority = Math.min(assessment.inWeight, assessment.outWeight);

  // A minority worth half the majority or more is a real disagreement, not noise.
  // Three shoppers against one is a verdict; two against one is a coin toss.
  if (minority > 0 && minority * 2 >= majority - EPSILON) {
    assessment.confidence = "DISPUTED";
    return assessment;
  }

  const confirmed = majority >= CONFIRMED_WEIGHT - EPSILON;
  assessment.confidence = leaningIn
    ? confirmed
      ? "LIKELY_IN"
      : "REPORTED_IN"
    : confirmed
      ? "LIKELY_OUT"
      : "REPORTED_OUT";
  assessment.staffBacked = leaningIn ? staffIn : staffOut;

  return assessment;
}

/* -------------------------------------------------------------------------- */
/* Cooldown                                                                    */
/* -------------------------------------------------------------------------- */

export type CooldownCheck = {
  allowed: boolean;
  retryAfterMinutes: number;
};

/**
 * One person, one brand, one store, once every two hours. Stops a single
 * enthusiastic user from manufacturing a "likely" verdict on their own.
 */
export function checkCooldown(
  lastReportAt: Date | null,
  now: Date,
  cooldownMinutes: number = REPORT_COOLDOWN_MINUTES,
): CooldownCheck {
  if (lastReportAt === null) return { allowed: true, retryAfterMinutes: 0 };

  const elapsed = minutesBetween(lastReportAt, now);
  if (elapsed >= cooldownMinutes) return { allowed: true, retryAfterMinutes: 0 };

  return { allowed: false, retryAfterMinutes: cooldownMinutes - elapsed };
}

export function expiryFor(
  createdAt: Date,
  windowMinutes: number = FRESH_WINDOW_MINUTES,
): Date {
  return new Date(createdAt.getTime() + windowMinutes * 60000);
}

/* -------------------------------------------------------------------------- */
/* Choosing where to send someone                                              */
/* -------------------------------------------------------------------------- */

export type AvailabilityRow<TStore, TBrand> = {
  store: TStore;
  brand: TBrand;
  distanceKm: number;
  assessment: Assessment;
};

export type BestBet<TStore, TBrand> =
  | { kind: "DIRECT"; row: AvailabilityRow<TStore, TBrand> }
  | { kind: "ALTERNATIVE"; row: AvailabilityRow<TStore, TBrand> }
  | { kind: "NONE" };

function byPromise<TStore, TBrand>(
  a: AvailabilityRow<TStore, TBrand>,
  b: AvailabilityRow<TStore, TBrand>,
): number {
  const rank =
    CONFIDENCE_RANK[a.assessment.confidence] -
    CONFIDENCE_RANK[b.assessment.confidence];
  return rank !== 0 ? rank : a.distanceKm - b.distanceKm;
}

/**
 * Pick the one store to lead with.
 *
 * If the shopper named a brand we try that brand first, then fall back to any
 * other brand of the same generic. Switching brand is a real decision, so the
 * caller must surface it as an alternative rather than silently substituting.
 */
export function pickBestBet<TStore, TBrand extends { id: string }>(
  rows: readonly AvailabilityRow<TStore, TBrand>[],
  requestedBrandId: string | null,
): BestBet<TStore, TBrand> {
  const promising = rows
    .filter((row) => isWorthTheTrip(row.assessment.confidence))
    .sort(byPromise);

  const [strongest] = promising;
  if (strongest === undefined) return { kind: "NONE" };

  if (requestedBrandId === null) return { kind: "DIRECT", row: strongest };

  const direct = promising.find((row) => row.brand.id === requestedBrandId);
  if (direct) return { kind: "DIRECT", row: direct };

  return { kind: "ALTERNATIVE", row: strongest };
}

/** Group flat rows into per-store shelves, nearest store first. */
export function groupByStore<TStore extends { id: string }, TBrand>(
  rows: readonly AvailabilityRow<TStore, TBrand>[],
): { store: TStore; distanceKm: number; items: AvailabilityRow<TStore, TBrand>[] }[] {
  const shelves = new Map<
    string,
    { store: TStore; distanceKm: number; items: AvailabilityRow<TStore, TBrand>[] }
  >();

  for (const row of rows) {
    const existing = shelves.get(row.store.id);
    if (existing) {
      existing.items.push(row);
    } else {
      shelves.set(row.store.id, {
        store: row.store,
        distanceKm: row.distanceKm,
        items: [row],
      });
    }
  }

  const ordered = [...shelves.values()].sort((a, b) => a.distanceKm - b.distanceKm);
  for (const shelf of ordered) shelf.items.sort(byPromise);
  return ordered;
}
