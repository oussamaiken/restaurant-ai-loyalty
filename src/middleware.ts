import { NextRequest, NextResponse } from 'next/server';

function getConfiguredAppOrigin(request: NextRequest): string {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (raw) {
    try {
      return new URL(raw).origin;
    } catch {
      // Fall back to request origin below if env URL is malformed
    }
  }
  return request.nextUrl.origin;
}

export function middleware(request: NextRequest) {
  const allowedOrigin = getConfiguredAppOrigin(request);
  const requestOrigin = request.headers.get('origin')?.trim() || '';

  const isLocalDevSameOrigin =
    process.env.NODE_ENV !== 'production' &&
    requestOrigin === request.nextUrl.origin;

  if (requestOrigin && requestOrigin !== allowedOrigin && !isLocalDevSameOrigin) {
    return NextResponse.json(
      { error: 'Forbidden cross-origin API request' },
      { status: 403 }
    );
  }

  if (request.method === 'OPTIONS') {
    const preflight = new NextResponse(null, { status: 204 });
    preflight.headers.set('Access-Control-Allow-Origin', allowedOrigin);
    preflight.headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    preflight.headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    preflight.headers.set('Access-Control-Allow-Credentials', 'true');
    preflight.headers.set('Vary', 'Origin');
    return preflight;
  }

  const response = NextResponse.next();
  response.headers.set('Access-Control-Allow-Origin', allowedOrigin);
  response.headers.set('Access-Control-Allow-Credentials', 'true');
  response.headers.set('Vary', 'Origin');
  return response;
}

export const config = {
  matcher: ['/api/:path*'],
};
