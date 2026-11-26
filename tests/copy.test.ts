import { test, describe } from "node:test";
import assert from "node:assert/strict";

import {
  describeAssessment,
  describeBestBet,
  formatAge,
  formatDuration,
  STATUS_LABEL,
} from "../src/lib/copy.ts";
import { assessStock, type ReportSource, type ReportStatus, type StockReport } from "../src/lib/stock.ts";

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
const describeFor = (reports: StockReport[]): string =>
  describeAssessment(assessStock(reports, NOW));

describe("formatAge", () => {
  test("covers the ranges a shopper sees", () => {
    assert.equal(formatAge(0), "just now");
    assert.equal(formatAge(1), "1 min ago");
    assert.equal(formatAge(25), "25 min ago");
    assert.equal(formatAge(60), "1 h ago");
    assert.equal(formatAge(90), "1 h 30 min ago");
    assert.equal(formatAge(200), "3 h 20 min ago");
    assert.equal(formatAge(480), "8 h ago");
  });
});

describe("formatDuration", () => {
  test("reads as a wait, not a timestamp", () => {
    assert.equal(formatDuration(20), "20 min");
    assert.equal(formatDuration(120), "2 h");
    assert.equal(formatDuration(95), "1 h 35 min");
  });
});

describe("describeAssessment", () => {
  test("nothing reported invites the shopper to be first", () => {
    assert.equal(describeFor([]), "No one has reported this yet. Be the first to check.");
  });

  test("a confirmed in-stock status names the count and the age", () => {
    assert.equal(
      describeFor([report(25, IN), report(40, IN)]),
      "Two people reported it in stock. The latest came in 25 min ago.",
    );
  });

  test("a staff-confirmed status says so instead of counting strangers", () => {
    assert.equal(
      describeFor([report(20, IN, "STAFF")]),
      "Confirmed in stock by the store 20 min ago.",
    );
  });

  test("a single report admits it is unconfirmed", () => {
    assert.equal(
      describeFor([report(10, IN)]),
      "One person reported it in stock, 10 min ago. Not confirmed yet.",
    );
  });

  test("a dispute tells the shopper to call", () => {
    assert.equal(
      describeFor([report(5, IN), report(30, OUT)]),
      "Recent reports disagree: 1 in stock, 1 out. Call before you go.",
    );
  });

  test("a stale status never pretends to be current", () => {
    assert.equal(
      describeFor([report(480, IN)]),
      "The last report, 8 h ago, said in stock. It may have changed since.",
    );
  });

  test("out-of-stock wording mirrors in-stock wording", () => {
    assert.equal(
      describeFor([report(30, OUT), report(50, OUT)]),
      "Two people reported it out of stock. The latest came in 30 min ago.",
    );
    assert.equal(
      describeFor([report(35, OUT)]),
      "One person reported it out of stock, 35 min ago. Not confirmed yet.",
    );
  });

  test("no sentence ever states stock as a bare fact", () => {
    const sentences = [
      describeFor([]),
      describeFor([report(10, IN)]),
      describeFor([report(10, IN), report(20, IN)]),
      describeFor([report(10, OUT)]),
      describeFor([report(10, OUT), report(20, OUT)]),
      describeFor([report(10, IN), report(20, OUT)]),
      describeFor([report(400, IN)]),
      describeFor([report(10, IN, "STAFF")]),
    ];

    for (const sentence of sentences) {
      assert.ok(sentence.length > 0);
      assert.match(sentence, /report|Confirmed|disagree|first to check/i, sentence);
      assert.ok(!sentence.includes("undefined"), sentence);
      assert.ok(!sentence.includes("NaN"), sentence);
      assert.match(sentence, /[.!]$/, `should end in a full stop: ${sentence}`);
    }
  });
});

describe("STATUS_LABEL", () => {
  test("labels are short, sentence case, and never shout", () => {
    for (const label of Object.values(STATUS_LABEL)) {
      assert.ok(label.length <= 22, label);
      assert.notEqual(label, label.toUpperCase());
      assert.ok(!label.includes("→"), label);
    }
  });
});

describe("describeBestBet", () => {
  test("a direct hit just names the brand", () => {
    const assessment = assessStock([report(25, IN), report(40, IN)], NOW);
    const text = describeBestBet(assessment, "Nandi Paracetamol 650", false, null, 3);
    assert.equal(
      text,
      "Two people reported Nandi Paracetamol 650 in stock. The latest came in 25 min ago.",
    );
  });

  test("an alternative explains the swap and defers to the pharmacist", () => {
    const assessment = assessStock([report(20, IN), report(30, IN)], NOW);
    const text = describeBestBet(
      assessment,
      "Vindhya Paracetamol 650",
      true,
      "Nandi Paracetamol 650",
      3,
    );

    assert.match(text, /^Nandi Paracetamol 650 has no recent in-stock report within 3 km\./);
    assert.match(text, /same salt and strength/);
    assert.match(text, /Check with the pharmacist before switching brands\.$/);
  });
});
