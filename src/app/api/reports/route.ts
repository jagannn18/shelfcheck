import { NextResponse } from "next/server";

import { getStockItem } from "@/lib/availability";
import { formatDuration } from "@/lib/copy";
import { prisma } from "@/lib/prisma";
import { writeLimiter } from "@/lib/rateLimit";
import { clientIpFrom, reporterHash } from "@/lib/reporter";
import { checkCooldown, expiryFor } from "@/lib/stock";
import { parseReportBody } from "@/lib/validation";
import type { ApiError, ReportResponse } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const ip = clientIpFrom(request.headers);

  const limit = writeLimiter.check(ip);
  if (!limit.allowed) {
    return NextResponse.json<ApiError>(
      { error: "Too many reports from this connection. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const salt = process.env["REPORTER_SALT"] ?? "";
  if (salt.trim() === "") {
    console.error("REPORTER_SALT is not set");
    return NextResponse.json<ApiError>(
      { error: "Reporting is misconfigured on the server." },
      { status: 500 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json<ApiError>({ error: "Send valid JSON." }, { status: 400 });
  }

  const parsed = parseReportBody(body);
  if (!parsed.ok) {
    return NextResponse.json<ApiError>({ error: parsed.error }, { status: 400 });
  }

  const { storeId, brandId, status } = parsed.value;

  try {
    // Confirm both ends exist before writing, so a typo cannot create an
    // orphan report and the shopper gets a clear message.
    const [store, brand] = await Promise.all([
      prisma.store.findFirst({
        where: { id: storeId, isActive: true },
        select: { id: true },
      }),
      prisma.brand.findUnique({
        where: { id: brandId },
        select: { id: true, name: true, manufacturer: true },
      }),
    ]);

    if (store === null) {
      return NextResponse.json<ApiError>({ error: "Unknown store." }, { status: 404 });
    }
    if (brand === null) {
      return NextResponse.json<ApiError>({ error: "Unknown brand." }, { status: 404 });
    }

    const hash = reporterHash(ip, request.headers.get("user-agent") ?? "", salt);

    const previous = await prisma.stockReport.findFirst({
      where: { reporterHash: hash, storeId, brandId },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });

    const now = new Date();
    const cooldown = checkCooldown(previous?.createdAt ?? null, now);
    if (!cooldown.allowed) {
      return NextResponse.json<ApiError>(
        {
          error: `You already reported this here. You can report again in ${formatDuration(
            cooldown.retryAfterMinutes,
          )}.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(cooldown.retryAfterMinutes * 60) },
        },
      );
    }

    await prisma.stockReport.create({
      data: {
        storeId,
        brandId,
        status,
        // Reports from the public web are always shopper-weighted. Staff and
        // store-feed sources are written by trusted server-side jobs only.
        source: "SHOPPER",
        reporterHash: hash,
        createdAt: now,
        expiresAt: expiryFor(now),
      },
    });

    const item = await getStockItem(storeId, {
      id: brand.id,
      name: brand.name,
      manufacturer: brand.manufacturer,
    });

    return NextResponse.json<ReportResponse>(
      {
        ok: true,
        storeId,
        brandId,
        item,
        message:
          status === "IN_STOCK"
            ? "In-stock report added. It expires in 6 hours."
            : "Out-of-stock report added. It expires in 6 hours.",
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("report failed", error);
    return NextResponse.json<ApiError>(
      { error: "Could not save that report." },
      { status: 500 },
    );
  }
}
