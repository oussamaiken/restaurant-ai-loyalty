import 'server-only';

import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { env } from '@/lib/env';

/**
 * Verifies Authorization: Bearer <CRON_SECRET> (or x-cron-secret header) in constant time.
 */
export function verifyCronRequest(request: NextRequest): NextResponse | null {
  let expectedSecret: string;
  try {
    expectedSecret = env.cronSecret();
  } catch {
    return NextResponse.json({ error: 'CRON_SECRET is not configured on server' }, { status: 500 });
  }

  const authHeader = request.headers.get('authorization') || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const headerToken = request.headers.get('x-cron-secret')?.trim() || '';
  const provided = bearerToken || headerToken;

  if (!provided) {
    return NextResponse.json({ error: 'Unauthorized cron invocation' }, { status: 401 });
  }

  const a = Buffer.from(provided);
  const b = Buffer.from(expectedSecret);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return NextResponse.json({ error: 'Invalid CRON_SECRET' }, { status: 401 });
  }

  return null;
}

/**
 * Returns local calendar parts for a given IANA timezone and optional offset in days.
 */
export function getLocalDateParts(timezone: string, addDays = 0): {
  hour: number;
  month: number;
  day: number;
  year: number;
} {
  const targetDate = new Date(Date.now() + addDays * 24 * 60 * 60 * 1000);
  let tz = timezone || 'UTC';
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz }).format(targetDate);
  } catch {
    tz = 'UTC';
  }

  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    hour12: false,
  }).formatToParts(targetDate);

  const getPart = (type: string) => Number(parts.find((p) => p.type === type)?.value || 0);
  const rawHour = getPart('hour');
  return {
    year: getPart('year'),
    month: getPart('month'),
    day: getPart('day'),
    hour: rawHour === 24 ? 0 : rawHour,
  };
}
