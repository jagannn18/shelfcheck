/** Shapes returned by the public API. Shared by the route handlers and the UI. */

import type { Confidence } from "@/lib/stock";

export type BrandSummary = {
  id: string;
  name: string;
  manufacturer: string | null;
};

export type GenericSummary = {
  id: string;
  name: string;
  strengthLabel: string;
  form: string;
  /** OTC, H, H1 or X under the Drugs and Cosmetics Rules. */
  scheduleClass: string;
  requiresPrescription: boolean;
  brands: BrandSummary[];
};

export type StoreSummary = {
  id: string;
  name: string;
  area: string;
  city: string;
  phone: string;
  isVerified: boolean;
};

export type StockItem = {
  brand: BrandSummary;
  confidence: Confidence;
  /** Short label for the tag, e.g. "Likely in stock". */
  label: string;
  /** Sentence explaining how the status was reached and how old it is. */
  detail: string;
  lastReportAt: string | null;
  freshReportCount: number;
};

export type StoreShelf = {
  store: StoreSummary;
  distanceKm: number;
  items: StockItem[];
};

export type BestBetView =
  | {
      kind: "DIRECT" | "ALTERNATIVE";
      store: StoreSummary;
      distanceKm: number;
      headline: string;
      detail: string;
    }
  | {
      kind: "NONE";
      /** Nearest store to call instead, when there is one. */
      store: StoreSummary | null;
      distanceKm: number | null;
      headline: string;
      detail: string;
    };

export type AvailabilityView = {
  generic: GenericSummary;
  requestedBrandId: string | null;
  radiusKm: number;
  storeCount: number;
  bestBet: BestBetView;
  shelves: StoreShelf[];
};

export type SearchResponse = { results: GenericSummary[] };

export type ReportResponse = {
  ok: true;
  brandId: string;
  storeId: string;
  item: StockItem;
  message: string;
};

export type ApiError = { error: string };
