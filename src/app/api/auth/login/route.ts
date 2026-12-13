import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { env } from '@/lib/env';
import {
  buildRateLimitKey,
  checkRateLimit,
  clearRateLimit,
  getClientIp,
  rateLimitExceededResponse,
  recordFailedAttempt,
} from '@/lib/rateLimit';
import { createClient } from '@/lib/supabase/server';

const authRequestSchema = z.object({
  mode: z.enum(['signin', 'signup', 'reset_password']).default('signin'),
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128).optional(),
}).strict();

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }

  const parsed = authRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || 'Invalid authentication payload' },
      { status: 400 }
    );
  }

  const { mode, password } = parsed.data;
  const email = parsed.data.email.toLowerCase();
  const ip = getClientIp(request);
  const limitKeys = [
    buildRateLimitKey(`auth_${mode}`, ip, email),
    buildRateLimitKey(`auth_ip`, ip),
  ];

  const guard = checkRateLimit(limitKeys);
  if (!guard.allowed) {
    return rateLimitExceededResponse(guard.retryAfterSeconds);
  }

  const supabase = await createClient();

  if (mode === 'reset_password') {
    const origin = (request.nextUrl.origin || env.appUrl()).replace(/\/+$/, '');
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${origin}/login`,
    });
    if (error) {
      console.error('[API /auth/login reset_password] Error:', error);
      const nextState = recordFailedAttempt(limitKeys);
      if (nextState.locked) {
        return rateLimitExceededResponse(nextState.retryAfterSeconds);
      }
      return NextResponse.json({ error: 'Unable to send reset email right now' }, { status: 400 });
    }
    // Count password-reset requests toward window to prevent abuse
    recordFailedAttempt(limitKeys);
    return NextResponse.json({
      ok: true,
      message:
        'Password reset instructions sent if this email exists. / A jelszó-visszaállítási linket elküldtük, ha létezik a fiók.',
    });
  }

  if (!password) {
    return NextResponse.json({ error: 'Password is required' }, { status: 400 });
  }

  if (mode === 'signin') {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.user) {
      console.error('[API /auth/login signin] Error:', error);
      const nextState = recordFailedAttempt(limitKeys);
      if (nextState.locked) {
        return rateLimitExceededResponse(nextState.retryAfterSeconds);
      }
      return NextResponse.json(
        { error: 'Invalid email or password' },
        { status: 401 }
      );
    }

    clearRateLimit(limitKeys);
    return NextResponse.json({ ok: true, hasSession: Boolean(data.session) });
  }

  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) {
    console.error('[API /auth/login signup] Error:', error);
    const nextState = recordFailedAttempt(limitKeys);
    if (nextState.locked) {
      return rateLimitExceededResponse(nextState.retryAfterSeconds);
    }
    return NextResponse.json({ error: 'Could not complete signup. Please check your details.' }, { status: 400 });
  }

  clearRateLimit(limitKeys);
  return NextResponse.json({ ok: true, hasSession: Boolean(data.session) });
}
