/**
 * Identifying a reporter without storing who they are.
 *
 * ShelfCheck needs to answer one question: "has this person already reported
 * this brand at this store in the last two hours?" It does not need to know who
 * they are. So we keep a salted hash of IP plus user agent and never the IP
 * itself. Rotating REPORTER_SALT invalidates every hash, which is a feature:
 * it caps how long any identifier stays linkable.
 *
 * See docs/privacy-and-compliance.md.
 */

import { createHash } from "node:crypto";

/** Truncated because 128 bits is ample for a rate-limit key and stores less. */
const HASH_LENGTH = 32;

export function reporterHash(
  ip: string,
  userAgent: string,
  salt: string,
): string {
  if (salt.trim() === "") {
    throw new Error("REPORTER_SALT is not set. Copy .env.example to .env.");
  }

  return createHash("sha256")
    .update(`${salt}|${ip}|${userAgent}`)
    .digest("hex")
    .slice(0, HASH_LENGTH);
}

/**
 * Pull the client IP out of proxy headers.
 *
 * x-forwarded-for is a client-controlled header, so the leftmost entry can be
 * spoofed. That is acceptable here because the hash only drives a soft
 * cooldown, never authorisation or anything a user could gain by evading.
 */
export function clientIpFrom(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded !== null && forwarded.trim() !== "") {
    const first = forwarded.split(",")[0];
    if (first !== undefined && first.trim() !== "") return first.trim();
  }

  const real = headers.get("x-real-ip");
  if (real !== null && real.trim() !== "") return real.trim();

  return "unknown";
}
