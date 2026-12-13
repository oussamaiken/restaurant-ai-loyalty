import 'server-only';

import { NextRequest, NextResponse } from 'next/server';

export const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 60 seconds
export const RATE_LIMIT_MAX_FAILURES = 5;
export const RATE_LIMIT_LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

interface RateLimitEntry {
  failures: number;
  windowStartedAt: number;
  lockedUntil: number;
  lastSeenAt: number;
}

const globalForRateLimit = globalThis as unknown as {
  __visitloopRateLimitStore?: Map<string, RateLimitEntry>;
};

const store: Map<string, RateLimitEntry> =
  globalForRateLimit.__visitloopRateLimitStore ??
  (globalForRateLimit.__visitloopRateLimitStore = new Map<string, RateLimitEntry>());

function pruneExpiredEntries(now: number) {
  if (store.size < 500) return;
  for (const [key, entry] of store.entries()) {
    const windowExpired = now - entry.windowStartedAt > RATE_LIMIT_WINDOW_MS;
    const lockoutExpired = entry.lockedUntil <= now;
    if (windowExpired && lockoutExpired && now - entry.lastSeenAt > RATE_LIMIT_LOCKOUT_MS) {
      store.delete(key);
    }
  }
}

export function getClientIp(request: NextRequest): string {
  const cfIp = request.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return 'unknown';
}

export function buildRateLimitKey(scope: string, ip: string, accountIdentifier?: string): string {
  const cleanAccount = (accountIdentifier || '').trim().toLowerCase() || 'anonymous';
  return `${scope}:${ip}:${cleanAccount}`;
}

export function checkRateLimit(keys: string | string[]): {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
} {
  const now = Date.now();
  const keyList = Array.isArray(keys) ? keys : [keys];
  let maxRetrySeconds = 0;
  let minRemaining = RATE_LIMIT_MAX_FAILURES;

  for (const key of keyList) {
    const entry = store.get(key);
    if (!entry) continue;

    if (entry.lockedUntil > now) {
      const secs = Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000));
      if (secs > maxRetrySeconds) maxRetrySeconds = secs;
      minRemaining = 0;
      continue;
    }

    if (now - entry.windowStartedAt > RATE_LIMIT_WINDOW_MS) {
      store.delete(key);
      continue;
    }

    const rem = Math.max(0, RATE_LIMIT_MAX_FAILURES - entry.failures);
    if (rem < minRemaining) minRemaining = rem;
    if (entry.failures >= RATE_LIMIT_MAX_FAILURES) {
      const secs = Math.max(
        1,
        Math.ceil((entry.windowStartedAt + RATE_LIMIT_WINDOW_MS - now) / 1000)
      );
      if (secs > maxRetrySeconds) maxRetrySeconds = secs;
    }
  }

  return {
    allowed: maxRetrySeconds === 0 && minRemaining > 0,
    retryAfterSeconds: maxRetrySeconds,
    remaining: minRemaining,
  };
}

export function recordFailedAttempt(keys: string | string[]): {
  locked: boolean;
  retryAfterSeconds: number;
  remaining: number;
} {
  const now = Date.now();
  pruneExpiredEntries(now);
  const keyList = Array.isArray(keys) ? keys : [keys];
  let locked = false;
  let retryAfterSeconds = 0;
  let remaining = RATE_LIMIT_MAX_FAILURES;

  for (const key of keyList) {
    const existing = store.get(key);
    let entry: RateLimitEntry;

    if (!existing || (existing.lockedUntil <= now && now - existing.windowStartedAt > RATE_LIMIT_WINDOW_MS)) {
      entry = {
        failures: 1,
        windowStartedAt: now,
        lockedUntil: 0,
        lastSeenAt: now,
      };
    } else {
      entry = {
        ...existing,
        failures: existing.failures + 1,
        lastSeenAt: now,
      };
    }

    if (entry.failures >= RATE_LIMIT_MAX_FAILURES) {
      entry.lockedUntil = now + RATE_LIMIT_LOCKOUT_MS;
      locked = true;
      retryAfterSeconds = Math.max(retryAfterSeconds, Math.ceil(RATE_LIMIT_LOCKOUT_MS / 1000));
      remaining = 0;
    } else {
      remaining = Math.min(remaining, Math.max(0, RATE_LIMIT_MAX_FAILURES - entry.failures));
    }

    store.set(key, entry);
  }

  return { locked, retryAfterSeconds, remaining };
}

export function clearRateLimit(keys: string | string[]) {
  const keyList = Array.isArray(keys) ? keys : [keys];
  for (const key of keyList) {
    store.delete(key);
  }
}

export function formatBilingualRateLimitMessage(retryAfterSeconds: number): string {
  const mins = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `Too many failed attempts. Locked for ${mins} minute${mins === 1 ? '' : 's'}. / Túl sok sikertelen próbálkozás. Zárolva ${mins} percre.`;
}

export function rateLimitExceededResponse(retryAfterSeconds: number): NextResponse {
  const safeSeconds = Math.max(1, Math.ceil(retryAfterSeconds));
  const message = formatBilingualRateLimitMessage(safeSeconds);
  return NextResponse.json(
    {
      error: message,
      retryAfterSeconds: safeSeconds,
    },
    {
      status: 429,
      headers: {
        'Retry-After': String(safeSeconds),
      },
    }
  );
}
