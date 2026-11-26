import { NextResponse } from "next/server";

import { getAvailability } from "@/lib/availability";
import { readLimiter } from "@/lib/rateLimit";
import { clientIpFrom } from "@/lib/reporter";
import { parseAvailabilityQuery } from "@/lib/validation";
import type { ApiError, AvailabilityView } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const limit = readLimiter.check(clientIpFrom(request.headers));
  if (!limit.allowed) {
    return NextResponse.json<ApiError>(
      { error: "Too many requests. Try again shortly." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const { searchParams } = new URL(request.url);
  const parsed = parseAvailabilityQuery(searchParams);
  if (!parsed.ok) {
    return NextResponse.json<ApiError>({ error: parsed.error }, { status: 400 });
  }

  try {
    const view = await getAvailability(parsed.value);
    if (view === null) {
      return NextResponse.json<ApiError>({ error: "Unknown medicine." }, { status: 404 });
    }

    // Stock moves, so this must never be served from a shared cache.
    return NextResponse.json<AvailabilityView>(view, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("availability lookup failed", error);
    return NextResponse.json<ApiError>(
      { error: "Availability is unavailable right now." },
      { status: 500 },
    );
  }
}
