import { test, describe } from "node:test";
import assert from "node:assert/strict";

import {
  assessStock,
  checkCooldown,
  expiryFor,
  groupByStore,
  pickBestBet,
  recencyWeight,
  minutesBetween,
  isWorthTheTrip,
  CONFIRMED_WEIGHT,
  FRESH_WINDOW_MINUTES,
  REPORT_COOLDOWN_MINUTES,
  type AvailabilityRow,
  type Assessment,
  type ReportSource,
  type ReportStatus,
  type StockReport,
} from "../src/lib/stock.ts";

const NOW = new Date("2026-11-26T10:00:00.000Z");

function report(
  minutesAgo: number,
  status: ReportStatus,
  source: ReportSource = "SHOPPER",
): StockReport {
  return { status, source, createdAt: new Date(NOW.getTime() - minutesAgo * 60_000) };
}

const IN = "IN_STOCK" as const;
const OUT = "OUT_OF_STOCK" as const;

describe("recencyWeight", () => {
  test("full weight under an hour", () => {
    assert.equal(recencyWeight(0), 1);
    assert.equal(recencyWeight(59), 1);
  });

  test("steps down at one hour and three hours", () => {
    assert.equal(recencyWeight(60), 0.6);
    assert.equal(recencyWeight(179), 0.6);
    assert.equal(recencyWeight(180), 0.3);
  });

  test("the freshness window is inclusive, and nothing counts past it", () => {
    assert.equal(recencyWeight(FRESH_WINDOW_MINUTES), 0.3);
    assert.equal(recencyWeight(FRESH_WINDOW_MINUTES + 1), 0);
  });

  test("a clock skewed into the future does not earn weight", () => {
    assert.equal(recencyWeight(-5), 0);
  });
});

describe("minutesBetween", () => {
  test("floors to whole minutes", () => {
    assert.equal(minutesBetween(new Date(NOW.getTime() - 90_000), NOW), 1);
  });

  test("never returns a negative age", () => {
    assert.equal(minutesBetween(new Date(NOW.getTime() + 60_000), NOW), 0);
  });
});

describe("assessStock", () => {
  test("no reports at all is UNKNOWN", () => {
    const result = assessStock([], NOW);
    assert.equal(result.confidence, "UNKNOWN");
    assert.equal(result.lastReportAt, null);
    assert.equal(result.ageMinutes, null);
    assert.equal(result.totalReportCount, 0);
  });

  test("two fresh shopper reports agreeing reach the confirmed threshold", () => {
    const result = assessStock([report(10, IN), report(25, IN)], NOW);
    assert.equal(result.confidence, "LIKELY_IN");
    assert.equal(result.inWeight, CONFIRMED_WEIGHT);
    assert.equal(result.freshInCount, 2);
    assert.equal(result.ageMinutes, 10, "age comes from the newest report");
    assert.equal(result.staffBacked, false);
  });

  test("a lone shopper report is reported, not likely", () => {
    const result = assessStock([report(5, IN)], NOW);
    assert.equal(result.confidence, "REPORTED_IN");
    assert.equal(result.inWeight, 1);
  });

  test("one staff report counts as much as two shoppers", () => {
    const result = assessStock([report(20, IN, "STAFF")], NOW);
    assert.equal(result.confidence, "LIKELY_IN");
    assert.equal(result.inWeight, 2);
    assert.equal(result.staffBacked, true);
  });

  test("a store feed outweighs a single shopper disagreeing", () => {
    const result = assessStock([report(10, IN, "STORE_FEED"), report(15, OUT)], NOW);
    assert.equal(result.inWeight, 3);
    assert.equal(result.outWeight, 1);
    assert.equal(result.confidence, "LIKELY_IN");
    assert.equal(result.staffBacked, true);
  });

  test("the out-of-stock side works the same way", () => {
    const result = assessStock([report(5, OUT), report(30, OUT)], NOW);
    assert.equal(result.confidence, "LIKELY_OUT");
    assert.equal(result.outWeight, 2);
    assert.equal(result.freshOutCount, 2);
  });

  test("a lone out report is not confirmed", () => {
    assert.equal(assessStock([report(5, OUT)], NOW).confidence, "REPORTED_OUT");
  });

  test("one for and one against is a dispute", () => {
    const result = assessStock([report(5, IN), report(30, OUT)], NOW);
    assert.equal(result.confidence, "DISPUTED");
    assert.equal(result.freshInCount, 1);
    assert.equal(result.freshOutCount, 1);
  });

  test("two against one is still a dispute, because a wasted trip is the cost of being wrong", () => {
    const result = assessStock([report(5, IN), report(10, IN), report(20, OUT)], NOW);
    assert.equal(result.inWeight, 2);
    assert.equal(result.outWeight, 1);
    assert.equal(result.confidence, "DISPUTED");
  });

  test("three against one is a verdict", () => {
    const result = assessStock(
      [report(5, IN), report(10, IN), report(15, IN), report(20, OUT)],
      NOW,
    );
    assert.equal(result.confidence, "LIKELY_IN");
    assert.equal(result.inWeight, 3);
  });

  test("an older agreeing report is worth less than a fresh one", () => {
    // 1.0 + 0.6 = 1.6, which is short of the confirmation threshold.
    const result = assessStock([report(25, IN), report(140, IN)], NOW);
    assert.equal(result.inWeight, 1.6);
    assert.equal(result.confidence, "REPORTED_IN");
    assert.equal(result.freshInCount, 2);
  });

  test("a fresh contradiction overturns decayed agreement", () => {
    // Two reports from this morning, one from ten minutes ago saying otherwise.
    const result = assessStock(
      [report(300, IN), report(320, IN), report(10, OUT)],
      NOW,
    );
    assert.equal(result.inWeight, 0.6);
    assert.equal(result.outWeight, 1);
    assert.equal(result.confidence, "DISPUTED");
  });

  test("everything expired is STALE and keeps the last known answer", () => {
    const result = assessStock([report(500, IN), report(400, OUT)], NOW);
    assert.equal(result.confidence, "STALE");
    assert.equal(result.lastReportStatus, OUT);
    assert.equal(result.ageMinutes, 400);
    assert.equal(result.freshReportCount, 0);
    assert.equal(result.totalReportCount, 2);
  });

  test("expired reports are ignored when a fresh one exists", () => {
    const result = assessStock([report(500, OUT), report(10, IN)], NOW);
    assert.equal(result.confidence, "REPORTED_IN");
    assert.equal(result.outWeight, 0);
    assert.equal(result.freshReportCount, 1);
  });

  test("a report exactly on the freshness boundary still counts", () => {
    const result = assessStock([report(FRESH_WINDOW_MINUTES, IN)], NOW);
    assert.equal(result.confidence, "REPORTED_IN");
    assert.equal(result.inWeight, 0.3);
  });

  test("floating point decay does not produce noise", () => {
    const result = assessStock([report(70, IN), report(80, IN), report(200, IN)], NOW);
    assert.equal(result.inWeight, 1.5, "0.6 + 0.6 + 0.3 must be exactly 1.5");
  });

  test("input order does not change the verdict", () => {
    const reports = [report(300, IN), report(10, OUT), report(140, IN)];
    const forwards = assessStock(reports, NOW);
    const backwards = assessStock([...reports].reverse(), NOW);
    assert.equal(forwards.confidence, backwards.confidence);
    assert.equal(forwards.ageMinutes, backwards.ageMinutes);
  });

  test("the input array is not mutated", () => {
    const reports = [report(300, IN), report(10, OUT)];
    const snapshot = reports.map((r) => r.createdAt.getTime());
    assessStock(reports, NOW);
    assert.deepEqual(reports.map((r) => r.createdAt.getTime()), snapshot);
  });
});

describe("isWorthTheTrip", () => {
  test("only positive, non-disputed signals qualify", () => {
    assert.equal(isWorthTheTrip("LIKELY_IN"), true);
    assert.equal(isWorthTheTrip("REPORTED_IN"), true);
    assert.equal(isWorthTheTrip("DISPUTED"), false);
    assert.equal(isWorthTheTrip("STALE"), false);
    assert.equal(isWorthTheTrip("UNKNOWN"), false);
    assert.equal(isWorthTheTrip("LIKELY_OUT"), false);
  });
});

describe("checkCooldown", () => {
  test("a first report is always allowed", () => {
    assert.deepEqual(checkCooldown(null, NOW), { allowed: true, retryAfterMinutes: 0 });
  });

  test("reporting again immediately is blocked for the full window", () => {
    const result = checkCooldown(NOW, NOW);
    assert.equal(result.allowed, false);
    assert.equal(result.retryAfterMinutes, REPORT_COOLDOWN_MINUTES);
  });

  test("the remaining wait counts down", () => {
    const thirtyMinutesAgo = new Date(NOW.getTime() - 30 * 60_000);
    assert.deepEqual(checkCooldown(thirtyMinutesAgo, NOW), {
      allowed: false,
      retryAfterMinutes: 90,
    });
  });

  test("the boundary itself is allowed", () => {
    const exactly = new Date(NOW.getTime() - REPORT_COOLDOWN_MINUTES * 60_000);
    assert.equal(checkCooldown(exactly, NOW).allowed, true);
  });

  test("the window length is configurable", () => {
    const tenMinutesAgo = new Date(NOW.getTime() - 10 * 60_000);
    assert.equal(checkCooldown(tenMinutesAgo, NOW, 5).allowed, true);
    assert.equal(checkCooldown(tenMinutesAgo, NOW, 30).retryAfterMinutes, 20);
  });
});

describe("expiryFor", () => {
  test("expiry is the freshness window after creation", () => {
    assert.equal(
      expiryFor(NOW).toISOString(),
      new Date(NOW.getTime() + FRESH_WINDOW_MINUTES * 60_000).toISOString(),
    );
  });

  test("an expired report is exactly one the engine ignores", () => {
    const created = new Date(NOW.getTime() - (FRESH_WINDOW_MINUTES + 1) * 60_000);
    assert.ok(expiryFor(created) < NOW);
    assert.equal(assessStock([{ status: IN, source: "SHOPPER", createdAt: created }], NOW).confidence, "STALE");
  });
});

/* -------------------------------------------------------------------------- */

type Store = { id: string; name: string };
type Brand = { id: string; name: string };

function row(
  storeId: string,
  brandId: string,
  distanceKm: number,
  reports: StockReport[],
): AvailabilityRow<Store, Brand> {
  return {
    store: { id: storeId, name: storeId },
    brand: { id: brandId, name: brandId },
    distanceKm,
    assessment: assessStock(reports, NOW),
  };
}

describe("pickBestBet", () => {
  test("nothing promising nearby returns NONE", () => {
    const rows = [row("s1", "b1", 0.4, [report(5, OUT), report(9, OUT)])];
    assert.equal(pickBestBet(rows, null).kind, "NONE");
  });

  test("with no brand preference, the strongest signal wins over the nearest", () => {
    const rows = [
      row("near", "b1", 0.2, [report(5, IN)]), // REPORTED_IN
      row("far", "b1", 2.5, [report(5, IN), report(6, IN)]), // LIKELY_IN
    ];
    const best = pickBestBet(rows, null);
    assert.equal(best.kind, "DIRECT");
    assert.equal(best.kind === "DIRECT" && best.row.store.id, "far");
  });

  test("among equally confident stores, the nearest wins", () => {
    const rows = [
      row("far", "b1", 3.1, [report(5, IN), report(6, IN)]),
      row("near", "b1", 0.6, [report(7, IN), report(8, IN)]),
    ];
    const best = pickBestBet(rows, null);
    assert.equal(best.kind === "DIRECT" && best.row.store.id, "near");
  });

  test("a requested brand is preferred even when another brand looks better", () => {
    const rows = [
      row("s1", "other", 0.3, [report(5, IN), report(6, IN, "STAFF")]),
      row("s2", "wanted", 4.0, [report(5, IN)]),
    ];
    const best = pickBestBet(rows, "wanted");
    assert.equal(best.kind, "DIRECT");
    assert.equal(best.kind === "DIRECT" && best.row.brand.id, "wanted");
  });

  test("when the requested brand is nowhere, a same-generic alternative is offered", () => {
    const rows = [
      row("s1", "wanted", 0.3, [report(5, OUT), report(6, OUT)]),
      row("s2", "other", 1.2, [report(5, IN), report(6, IN)]),
    ];
    const best = pickBestBet(rows, "wanted");
    assert.equal(best.kind, "ALTERNATIVE");
    assert.equal(best.kind === "ALTERNATIVE" && best.row.brand.id, "other");
  });

  test("disputed stores are never offered as the best bet", () => {
    const rows = [row("s1", "b1", 0.1, [report(5, IN), report(6, OUT)])];
    assert.equal(pickBestBet(rows, null).kind, "NONE");
  });
});

describe("groupByStore", () => {
  test("rows collapse into shelves ordered by distance", () => {
    const rows = [
      row("far", "b1", 2.0, [report(5, IN)]),
      row("near", "b1", 0.5, [report(5, OUT)]),
      row("near", "b2", 0.5, [report(5, IN)]),
    ];
    const shelves = groupByStore(rows);
    assert.deepEqual(shelves.map((s) => s.store.id), ["near", "far"]);
    assert.equal(shelves[0]?.items.length, 2);
  });

  test("within a shelf, the most promising brand is listed first", () => {
    const rows = [
      row("s1", "out", 0.5, [report(5, OUT), report(6, OUT)]),
      row("s1", "in", 0.5, [report(5, IN), report(6, IN)]),
    ];
    const shelf = groupByStore(rows)[0];
    assert.deepEqual(shelf?.items.map((i) => i.brand.id), ["in", "out"]);
  });

  test("an empty input yields no shelves", () => {
    const empty: AvailabilityRow<Store, Brand>[] = [];
    assert.deepEqual(groupByStore(empty), []);
  });
});

describe("assessment shape", () => {
  test("every confidence value the engine can emit is handled downstream", () => {
    const emitted = new Set<Assessment["confidence"]>();
    emitted.add(assessStock([], NOW).confidence);
    emitted.add(assessStock([report(500, IN)], NOW).confidence);
    emitted.add(assessStock([report(5, IN)], NOW).confidence);
    emitted.add(assessStock([report(5, IN), report(6, IN)], NOW).confidence);
    emitted.add(assessStock([report(5, OUT)], NOW).confidence);
    emitted.add(assessStock([report(5, OUT), report(6, OUT)], NOW).confidence);
    emitted.add(assessStock([report(5, IN), report(6, OUT)], NOW).confidence);

    assert.deepEqual(
      [...emitted].sort(),
      ["DISPUTED", "LIKELY_IN", "LIKELY_OUT", "REPORTED_IN", "REPORTED_OUT", "STALE", "UNKNOWN"],
    );
  });
});
