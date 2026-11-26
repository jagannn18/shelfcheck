/**
 * Sample data for local development and demos.
 *
 * Every pharmacy, brand, manufacturer, phone number and report here is
 * invented. Brand names are deliberately built from a fictional manufacturer
 * plus the salt (for example "Nandi Paracetamol 650") so they cannot be
 * confused with a real product, while still demonstrating the thing that
 * matters: two brands of the same composition are interchangeable to the
 * shopper but stocked separately by the store.
 *
 * Coordinates cluster around Indiranagar, Bengaluru, which is also the
 * fallback location in the UI.
 *
 * This file is kept free of imports so the data can be checked by the test
 * suite without a database or a Prisma client.
 */

export const CENTRE = { lat: 12.9784, lng: 77.6408 };

/** Degrees per kilometre at this latitude, near enough for sample data. */
export const KM_LAT = 1 / 111.32;
export const KM_LNG = 1 / (111.32 * Math.cos((CENTRE.lat * Math.PI) / 180));

export const FRESH_WINDOW_MINUTES = 360;

export type ScheduleClass = "OTC" | "H" | "H1" | "X";
export type ReportStatus = "IN_STOCK" | "OUT_OF_STOCK";
export type ReportSource = "SHOPPER" | "STAFF" | "STORE_FEED";

export type StoreSeed = {
  key: string;
  name: string;
  addressLine: string;
  area: string;
  pincode: string;
  northKm: number;
  eastKm: number;
  phone: string;
  isVerified: boolean;
};

export const STORES: StoreSeed[] = [
  {
    key: "saikrupa",
    name: "Sai Krupa Medicals",
    addressLine: "14, 100 Feet Road",
    area: "Indiranagar",
    pincode: "560038",
    northKm: 0.4,
    eastKm: 0,
    phone: "+919000000001",
    isVerified: true,
  },
  {
    key: "carepoint",
    name: "CarePoint Chemists",
    addressLine: "22, 12th Main",
    area: "Indiranagar",
    pincode: "560038",
    northKm: -0.9,
    eastKm: 0,
    phone: "+919000000002",
    isVerified: true,
  },
  {
    key: "twelfthmain",
    name: "12th Main Pharmacy",
    addressLine: "5, 12th Main Road",
    area: "Indiranagar",
    pincode: "560008",
    northKm: 0,
    eastKm: 1.1,
    phone: "+919000000003",
    isVerified: false,
  },
  {
    key: "janata",
    name: "Janata Medical Stores",
    addressLine: "61, CMH Road",
    area: "Indiranagar",
    pincode: "560038",
    northKm: 1.6,
    eastKm: 0,
    phone: "+919000000004",
    isVerified: false,
  },
  {
    key: "healthpharm",
    name: "Indiranagar Health Pharmacy",
    addressLine: "3, Defence Colony",
    area: "Indiranagar",
    pincode: "560038",
    northKm: 0,
    eastKm: -2.3,
    phone: "+919000000005",
    isVerified: true,
  },
  {
    key: "domlur",
    name: "Domlur Family Chemist",
    addressLine: "9, Amarjyoti Layout",
    area: "Domlur",
    pincode: "560071",
    northKm: -2.9,
    eastKm: 0,
    phone: "+919000000006",
    isVerified: false,
  },
  {
    key: "citymedico",
    name: "City Medico Hub",
    addressLine: "40, Old Airport Road",
    area: "Kodihalli",
    pincode: "560008",
    northKm: 0,
    eastKm: 3.8,
    phone: "+919000000007",
    isVerified: false,
  },
  {
    key: "lakshmi",
    name: "Lakshmi Drug House",
    addressLine: "77, Jeevan Bima Nagar Main Road",
    area: "Jeevan Bima Nagar",
    pincode: "560075",
    northKm: 4.6,
    eastKm: 0,
    phone: "+919000000008",
    isVerified: false,
  },
];

export type BrandSeed = { key: string; name: string; manufacturer: string };

export type GenericSeed = {
  name: string;
  strengthLabel: string;
  form: string;
  scheduleClass: ScheduleClass;
  brands: BrandSeed[];
};

export const GENERICS: GenericSeed[] = [
  {
    name: "Paracetamol",
    strengthLabel: "650 mg",
    form: "Tablet",
    scheduleClass: "OTC",
    brands: [
      { key: "pcm-nandi", name: "Nandi Paracetamol 650", manufacturer: "Nandi Pharma" },
      { key: "pcm-vindhya", name: "Vindhya Paracetamol 650", manufacturer: "Vindhya Labs" },
    ],
  },
  {
    name: "Cetirizine",
    strengthLabel: "10 mg",
    form: "Tablet",
    scheduleClass: "OTC",
    brands: [
      { key: "ctz-nandi", name: "Nandi Cetirizine 10", manufacturer: "Nandi Pharma" },
      { key: "ctz-sahyadri", name: "Sahyadri Cetirizine 10", manufacturer: "Sahyadri Remedies" },
    ],
  },
  {
    name: "Oral Rehydration Salts",
    strengthLabel: "21.8 g",
    form: "Sachet",
    scheduleClass: "OTC",
    brands: [{ key: "ors-nandi", name: "Nandi ORS Orange", manufacturer: "Nandi Pharma" }],
  },
  {
    name: "Azithromycin",
    strengthLabel: "500 mg",
    form: "Tablet",
    scheduleClass: "H",
    brands: [
      { key: "azi-vindhya", name: "Vindhya Azithromycin 500", manufacturer: "Vindhya Labs" },
      {
        key: "azi-sahyadri",
        name: "Sahyadri Azithromycin 500",
        manufacturer: "Sahyadri Remedies",
      },
    ],
  },
  {
    name: "Amoxicillin",
    strengthLabel: "500 mg",
    form: "Capsule",
    scheduleClass: "H",
    brands: [{ key: "amx-nandi", name: "Nandi Amoxicillin 500", manufacturer: "Nandi Pharma" }],
  },
  {
    name: "Metformin",
    strengthLabel: "500 mg",
    form: "Tablet",
    scheduleClass: "H",
    brands: [
      { key: "met-vindhya", name: "Vindhya Metformin 500", manufacturer: "Vindhya Labs" },
      { key: "met-sahyadri", name: "Sahyadri Metformin 500", manufacturer: "Sahyadri Remedies" },
    ],
  },
  {
    name: "Salbutamol",
    strengthLabel: "100 mcg",
    form: "Inhaler",
    scheduleClass: "H",
    brands: [
      {
        key: "sal-sahyadri",
        name: "Sahyadri Salbutamol Inhaler",
        manufacturer: "Sahyadri Remedies",
      },
    ],
  },
];

export type ReportSeed = [
  storeKey: string,
  brandKey: string,
  minutesAgo: number,
  status: ReportStatus,
  source: ReportSource,
];

/**
 * Chosen so a fresh clone shows every status the engine can produce: confirmed
 * both ways, single unconfirmed reports, a genuine disagreement, a stale
 * report, staff and store-feed confirmations, and pairs with nothing reported.
 */
export const REPORTS: ReportSeed[] = [
  ["saikrupa", "pcm-nandi", 25, "IN_STOCK", "SHOPPER"],
  ["saikrupa", "pcm-nandi", 40, "IN_STOCK", "STAFF"],
  ["saikrupa", "pcm-vindhya", 20, "OUT_OF_STOCK", "SHOPPER"],
  ["saikrupa", "pcm-vindhya", 45, "OUT_OF_STOCK", "SHOPPER"],
  ["saikrupa", "ctz-nandi", 90, "IN_STOCK", "SHOPPER"],

  ["carepoint", "pcm-vindhya", 35, "OUT_OF_STOCK", "SHOPPER"],
  ["carepoint", "azi-vindhya", 20, "IN_STOCK", "SHOPPER"],
  ["carepoint", "azi-vindhya", 45, "IN_STOCK", "SHOPPER"],
  ["carepoint", "ors-nandi", 15, "IN_STOCK", "STORE_FEED"],

  ["twelfthmain", "ctz-sahyadri", 30, "IN_STOCK", "SHOPPER"],
  ["twelfthmain", "ctz-sahyadri", 55, "IN_STOCK", "SHOPPER"],
  ["twelfthmain", "met-vindhya", 200, "IN_STOCK", "SHOPPER"],

  ["janata", "pcm-nandi", 480, "IN_STOCK", "SHOPPER"],
  ["janata", "pcm-vindhya", 30, "IN_STOCK", "SHOPPER"],
  ["janata", "pcm-vindhya", 50, "OUT_OF_STOCK", "SHOPPER"],
  ["janata", "amx-nandi", 25, "OUT_OF_STOCK", "SHOPPER"],
  ["janata", "amx-nandi", 60, "OUT_OF_STOCK", "SHOPPER"],

  ["healthpharm", "pcm-nandi", 30, "OUT_OF_STOCK", "SHOPPER"],
  ["healthpharm", "pcm-nandi", 45, "OUT_OF_STOCK", "SHOPPER"],
  ["healthpharm", "pcm-vindhya", 55, "IN_STOCK", "SHOPPER"],
  ["healthpharm", "pcm-vindhya", 140, "IN_STOCK", "SHOPPER"],
  ["healthpharm", "sal-sahyadri", 35, "IN_STOCK", "STAFF"],

  ["domlur", "met-sahyadri", 40, "IN_STOCK", "SHOPPER"],
  ["domlur", "met-sahyadri", 70, "IN_STOCK", "SHOPPER"],
  ["domlur", "azi-sahyadri", 25, "OUT_OF_STOCK", "SHOPPER"],

  ["citymedico", "pcm-vindhya", 400, "IN_STOCK", "SHOPPER"],
  ["citymedico", "ctz-sahyadri", 30, "OUT_OF_STOCK", "SHOPPER"],
  ["citymedico", "ctz-sahyadri", 50, "OUT_OF_STOCK", "SHOPPER"],
  ["citymedico", "amx-nandi", 10, "IN_STOCK", "STORE_FEED"],

  ["lakshmi", "pcm-nandi", 15, "IN_STOCK", "SHOPPER"],
  ["lakshmi", "pcm-nandi", 35, "IN_STOCK", "SHOPPER"],
  ["lakshmi", "pcm-nandi", 70, "IN_STOCK", "STAFF"],
  ["lakshmi", "sal-sahyadri", 300, "OUT_OF_STOCK", "SHOPPER"],
];

/** The haystack a search term is matched against. */
export function buildSearchText(generic: GenericSeed): string {
  return [
    generic.name,
    generic.strengthLabel,
    generic.form,
    ...generic.brands.map((brand) => brand.name),
    ...generic.brands.map((brand) => brand.manufacturer),
  ]
    .join(" ")
    .toLowerCase();
}
