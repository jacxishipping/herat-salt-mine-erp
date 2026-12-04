/**
 * In-process login throttle.
 *
 * The ERP runs as a single Next.js server on the mine LAN, so a module-level
 * counter is enough to stop password guessing without adding Redis. Two limits
 * apply: a per-email budget that survives an attacker rotating source
 * addresses, and a per-address budget that survives an attacker rotating
 * emails. Both are fixed windows, which is coarse but predictable.
 */

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS_PER_EMAIL = 5;
const MAX_ATTEMPTS_PER_ADDRESS = 20;

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

function hit(key: string, limit: number, now: number): boolean {
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  bucket.count += 1;
  return bucket.count <= limit;
}

function prune(now: number) {
  if (buckets.size < 512) return;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

export interface LoginAttempt {
  email: string;
  address: string;
}

export interface ThrottleResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export function checkLoginThrottle({ email, address }: LoginAttempt): ThrottleResult {
  const now = Date.now();
  prune(now);
  const emailKey = `email:${email.toLowerCase()}`;
  const addressKey = `address:${address}`;

  const emailOk = hit(emailKey, MAX_ATTEMPTS_PER_EMAIL, now);
  const addressOk = hit(addressKey, MAX_ATTEMPTS_PER_ADDRESS, now);
  if (emailOk && addressOk) return { allowed: true, retryAfterSeconds: 0 };

  const resetAt = Math.max(
    buckets.get(emailKey)?.resetAt ?? now,
    buckets.get(addressKey)?.resetAt ?? now
  );
  return {
    allowed: false,
    retryAfterSeconds: Math.max(1, Math.ceil((resetAt - now) / 1000)),
  };
}

/** Called after a successful login so a legitimate operator is not penalised. */
export function clearLoginThrottle({ email, address }: LoginAttempt) {
  buckets.delete(`email:${email.toLowerCase()}`);
  buckets.delete(`address:${address}`);
}

/** Test hook: drop all counters. */
export function resetLoginThrottle() {
  buckets.clear();
}

export function clientAddress(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}
