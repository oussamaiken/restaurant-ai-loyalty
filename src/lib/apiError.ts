import { NextResponse } from 'next/server';

/**
 * Logs full error details strictly on the server and returns a safe generic
 * JSON message to clients so internal DB errors or stack traces never leak.
 */
export function serverError(
  context: string,
  err: unknown,
  publicMessage = 'Internal server error',
  status = 500
): NextResponse {
  console.error(`[${context}]`, err);
  return NextResponse.json({ error: publicMessage }, { status });
}
