/**
 * Turning an assessment into a sentence a shopper can act on.
 *
 * This lives apart from the React components because the wording is part of the
 * product's promise, not decoration: every status has to say how it was reached
 * and how old it is. Keeping it here means it can be unit tested.
 *
 * The only import is a type, which is erased at runtime, so this stays a leaf.
 */

import type { Assessment, Confidence } from "@/lib/stock";

const COUNT_WORDS = ["no", "one", "two", "three", "four", "five", "six"];

function countWord(n: number): string {
  return COUNT_WORDS[n] ?? String(n);
}

/** "just now", "25 min ago", "1 h 30 min ago" */
export function formatAge(minutes: number): string {
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;

  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h ago` : `${hours} h ${rest} min ago`;
}

/** "2 h", used for "you can report again in ...". */
export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

export const STATUS_LABEL: Record<Confidence, string> = {
  LIKELY_IN: "Likely in stock",
  REPORTED_IN: "Reported in stock",
  DISPUTED: "Reports disagree",
  STALE: "No recent reports",
  UNKNOWN: "No reports yet",
  REPORTED_OUT: "Reported out",
  LIKELY_OUT: "Likely out of stock",
};

/**
 * The explanation under the tag. Never states stock as fact: it says who
 * reported what, and when.
 */
export function describeAssessment(assessment: Assessment): string {
  const age = assessment.ageMinutes === null ? "" : formatAge(assessment.ageMinutes);

  switch (assessment.confidence) {
    case "UNKNOWN":
      return "No one has reported this yet. Be the first to check.";

    case "STALE": {
      const what = assessment.lastReportStatus === "IN_STOCK" ? "in stock" : "out of stock";
      return `The last report, ${age}, said ${what}. It may have changed since.`;
    }

    case "DISPUTED":
      return `Recent reports disagree: ${assessment.freshInCount} in stock, ${assessment.freshOutCount} out. Call before you go.`;

    case "LIKELY_IN":
      if (assessment.staffBacked) {
        return `Confirmed in stock by the store ${age}.`;
      }
      return `${capitalise(countWord(assessment.freshInCount))} people reported it in stock. The latest came in ${age}.`;

    case "REPORTED_IN":
      return `One person reported it in stock, ${age}. Not confirmed yet.`;

    case "LIKELY_OUT":
      if (assessment.staffBacked) {
        return `Confirmed out of stock by the store ${age}.`;
      }
      return `${capitalise(countWord(assessment.freshOutCount))} people reported it out of stock. The latest came in ${age}.`;

    case "REPORTED_OUT":
      return `One person reported it out of stock, ${age}. Not confirmed yet.`;

    default: {
      const exhaustive: never = assessment.confidence;
      return exhaustive;
    }
  }
}

function capitalise(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/** Headline sentence for the single store we lead with. */
export function describeBestBet(
  assessment: Assessment,
  brandName: string,
  isAlternative: boolean,
  requestedBrandName: string | null,
  radiusKm: number,
): string {
  const base = describeAssessment(assessment).replace(/\bit\b/, brandName);

  if (!isAlternative || requestedBrandName === null) return base;

  return (
    `${requestedBrandName} has no recent in-stock report within ${radiusKm} km. ` +
    `${brandName} has the same salt and strength. ${base} ` +
    `Check with the pharmacist before switching brands.`
  );
}
