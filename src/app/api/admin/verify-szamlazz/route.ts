import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeRole } from '@/lib/authGuard';
import { createAdminClient } from '@/lib/supabase/admin';

const verifySchema = z
  .object({
    agentKey: z.string().trim(),
  })
  .strict();

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function GET(request: NextRequest) {
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from('table_orders')
    .select(
      'id, tracking_code, order_type, total, payment_method, invoice_provider, invoice_number, invoice_pdf_url, nav_status, buyer_name, buyer_tax_number, closed_at, opened_at'
    )
    .eq('restaurant_id', guard.restaurantId)
    .not('invoice_number', 'is', null)
    .order('closed_at', { ascending: false })
    .limit(25);

  if (error) {
    if (error.code === '42703' || error.code === 'PGRST204') {
      return NextResponse.json({ invoices: [] });
    }
    return NextResponse.json({ error: 'Failed to load recent invoices' }, { status: 500 });
  }

  return NextResponse.json({ invoices: data ?? [] });
}

export async function POST(request: NextRequest) {
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ valid: false, message: 'Malformed request body' }, { status: 400 });
  }

  const parsed = verifySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ valid: false, message: 'Invalid key format' }, { status: 400 });
  }

  const agentKey = parsed.data.agentKey.trim();
  if (agentKey.length < 20) {
    return NextResponse.json(
      { valid: false, message: 'Invalid key format (must be at least 20 characters)' },
      { status: 400 }
    );
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<xmlszamlapdf xmlns="http://www.szamlazz.hu/xmlszamlapdf" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.szamlazz.hu/xmlszamlapdf https://www.szamlazz.hu/szamla/docs/xsds/agentpdf/xmlszamlapdf.xsd">
  <szamlaagentkulcs>${escapeXml(agentKey)}</szamlaagentkulcs>
  <szamlaszam>TEST-CHECK-000</szamlaszam>
  <valaszVerzio>1</valaszVerzio>
</xmlszamlapdf>`;

  try {
    const formData = new FormData();
    const xmlBlob = new Blob([xml], { type: 'application/xml; charset=utf-8' });
    formData.append('action-szamla_agent_pdf', xmlBlob, 'check.xml');

    const response = await fetch('https://www.szamlazz.hu/szamla/', {
      method: 'POST',
      body: formData,
    });

    const errCode = (response.headers.get('szlahu_error_code') || '').trim();
    const rawErrMsg = response.headers.get('szlahu_error') || '';
    let errMsg = rawErrMsg;
    try {
      errMsg = decodeURIComponent(rawErrMsg);
    } catch {
      // Keep raw error string
    }

    const lowerErr = errMsg.toLowerCase();
    const isAuthError =
      errCode === '57' ||
      errCode === '3' ||
      errCode === '56' ||
      errCode === '134' ||
      lowerErr.includes('kulcs') ||
      lowerErr.includes('bejelentkez') ||
      lowerErr.includes('agent') ||
      lowerErr.includes('invalid') ||
      lowerErr.includes('jogosultság') ||
      lowerErr.includes('felhasználó');

    if (isAuthError) {
      return NextResponse.json({
        valid: false,
        code: errCode || undefined,
        message: 'Invalid Számlázz.hu Agent Key',
      });
    }

    // If Számlázz.hu responded with "invoice TEST-CHECK-000 not found" (e.g. code 7/161) or OK,
    // authentication with the Agent Key succeeded cleanly without creating any invoice.
    if (response.ok || errCode === '7' || errCode === '161' || lowerErr.includes('számla')) {
      return NextResponse.json({
        valid: true,
        message: 'Verified with Számlázz.hu',
      });
    }

    return NextResponse.json({
      valid: false,
      code: errCode || undefined,
      message: errMsg || 'Invalid Számlázz.hu Agent Key',
    });
  } catch (err) {
    console.error('[API /admin/verify-szamlazz] Request error:', err);
    return NextResponse.json(
      { valid: false, message: 'Could not reach Számlázz.hu servers. Please try again.' },
      { status: 502 }
    );
  }
}
