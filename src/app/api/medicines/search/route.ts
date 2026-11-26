import { NextResponse } from "next/server";

import { searchGenerics } from "@/lib/availability";
import { readLimiter } from "@/lib/rateLimit";
import { clientIpFrom } from "@/lib/reporter";
import { parseSearchQuery } from "@/lib/validation";
import type { ApiError, SearchResponse } from "@/types";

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
  const parsed = parseSearchQuery(searchParams.get("q"));
  if (!parsed.ok) {
    return NextResponse.json<ApiError>({ error: parsed.error }, { status: 400 });
  }

  try {
    const results = await searchGenerics(parsed.value);
    return NextResponse.json<SearchResponse>({ results });
  } catch (error) {
    console.error("medicine search failed", error);
    return NextResponse.json<ApiError>(
      { error: "Search is unavailable right now." },
      { status: 500 },
    );
  }
}
