/**
 * Loads the sample data in seed-data.ts into Postgres.
 *
 * Run with: npm run db:seed
 * Safe to re-run: it clears the tables it owns first.
 */

import { PrismaClient } from "@prisma/client";

import {
  CENTRE,
  FRESH_WINDOW_MINUTES,
  GENERICS,
  KM_LAT,
  KM_LNG,
  REPORTS,
  STORES,
  buildSearchText,
} from "./seed-data.ts";

const prisma = new PrismaClient();

const minutesAgo = (minutes: number): Date => new Date(Date.now() - minutes * 60_000);

async function main(): Promise<void> {
  console.log("Clearing existing data");
  await prisma.stockReport.deleteMany();
  await prisma.brand.deleteMany();
  await prisma.generic.deleteMany();
  await prisma.store.deleteMany();

  console.log("Seeding pharmacies");
  const storeIds = new Map<string, string>();
  for (const store of STORES) {
    const created = await prisma.store.create({
      data: {
        name: store.name,
        addressLine: store.addressLine,
        area: store.area,
        city: "Bengaluru",
        pincode: store.pincode,
        lat: CENTRE.lat + store.northKm * KM_LAT,
        lng: CENTRE.lng + store.eastKm * KM_LNG,
        phone: store.phone,
        isVerified: store.isVerified,
        isActive: true,
      },
      select: { id: true },
    });
    storeIds.set(store.key, created.id);
  }

  console.log("Seeding medicines");
  const brandIds = new Map<string, string>();
  for (const generic of GENERICS) {
    const created = await prisma.generic.create({
      data: {
        name: generic.name,
        strengthLabel: generic.strengthLabel,
        form: generic.form,
        scheduleClass: generic.scheduleClass,
        searchText: buildSearchText(generic),
        brands: {
          create: generic.brands.map((brand) => ({
            name: brand.name,
            manufacturer: brand.manufacturer,
          })),
        },
      },
      include: { brands: true },
    });

    for (const seed of generic.brands) {
      const match = created.brands.find((brand) => brand.name === seed.name);
      if (match !== undefined) brandIds.set(seed.key, match.id);
    }
  }

  console.log("Seeding stock reports");
  let written = 0;
  for (const [storeKey, brandKey, ago, status, source] of REPORTS) {
    const storeId = storeIds.get(storeKey);
    const brandId = brandIds.get(brandKey);
    if (storeId === undefined || brandId === undefined) {
      throw new Error(`Seed refers to an unknown store or brand: ${storeKey} / ${brandKey}`);
    }

    const createdAt = minutesAgo(ago);
    await prisma.stockReport.create({
      data: {
        storeId,
        brandId,
        status,
        source,
        // Synthetic hashes, so seed rows never collide with a real reporter's cooldown.
        reporterHash: `seed-${storeKey}-${brandKey}`.slice(0, 32),
        createdAt,
        expiresAt: new Date(createdAt.getTime() + FRESH_WINDOW_MINUTES * 60_000),
      },
    });
    written += 1;
  }

  console.log(
    `Done: ${STORES.length} pharmacies, ${GENERICS.length} medicines, ${brandIds.size} brands, ${written} reports.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => {
    void prisma.$disconnect();
  });
