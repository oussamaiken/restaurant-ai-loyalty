import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { env } from '@/lib/env';
import { parseSafeCodeParam } from '@/lib/sqlSafe';
import type { Customer, PublicRestaurant } from '@/types/database';

/**
 * Serves Apple Wallet (.pkpass) configuration probe or pass metadata.
 * When Apple Developer Pass Type certificates are configured in env vars,
 * returns pass signing metadata; otherwise directs the client to the instant
 * /wallet/[serial] interactive mobile pass & offline QR page.
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ customerToken: string }> }
) {
  const { customerToken } = await context.params;
  const cleanToken = parseSafeCodeParam(customerToken, 10, 128);
  if (!cleanToken) {
    return NextResponse.json({ error: 'Invalid customer pass token' }, { status: 400 });
  }

  const supabase = createAdminClient();
  const { data: customer } = await supabase
    .from('customers')
    .select('id, restaurant_id, full_name, loyalty_points, visit_stamps, free_dishes_available, wallet_pass_serial')
    .eq('access_token', cleanToken)
    .maybeSingle<Customer>();

  if (!customer) {
    return NextResponse.json({ error: 'Customer pass not found' }, { status: 404 });
  }

  const { data: restaurant } = await supabase
    .from('public_restaurants')
    .select('id, name, slug, stamp_card_target, stamp_card_reward_title')
    .eq('id', customer.restaurant_id)
    .maybeSingle<PublicRestaurant>();

  if (!restaurant) {
    return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
  }

  const serial =
    customer.wallet_pass_serial || `VL-${customer.id.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
  const walletUrl = `${env.appUrl()}/wallet/${encodeURIComponent(serial)}`;

  const certsConfigured = Boolean(
    env.appleWalletPassTypeId() &&
      env.appleWalletTeamId() &&
      env.appleWalletCertPem() &&
      env.appleWalletKeyPem()
  );

  const passJson = {
    formatVersion: 1,
    passTypeIdentifier: env.appleWalletPassTypeId() || 'pass.com.visitloop.loyalty',
    serialNumber: serial,
    teamIdentifier: env.appleWalletTeamId() || 'VISITLOOP0',
    organizationName: restaurant.name,
    description: `${restaurant.name} VIP Stamp Card`,
    backgroundColor: 'rgb(24, 24, 27)',
    foregroundColor: 'rgb(255, 255, 255)',
    labelColor: 'rgb(245, 158, 11)',
    barcode: {
      message: serial,
      format: 'PKBarcodeFormatQR',
      messageEncoding: 'iso-8859-1',
    },
    storeCard: {
      primaryFields: [
        {
          key: 'stamps',
          label: 'STAMP CARD PROGRESS',
          value: `${customer.visit_stamps ?? 0} / ${restaurant.stamp_card_target ?? 4}`,
        },
      ],
      secondaryFields: [
        {
          key: 'free_dishes',
          label: 'FREE DISHES READY',
          value: String(customer.free_dishes_available ?? 0),
        },
        {
          key: 'member',
          label: 'VIP MEMBER',
          value: customer.full_name,
        },
      ],
    },
  };

  return NextResponse.json({
    appleWalletConfigured: certsConfigured,
    serial,
    walletUrl,
    passJson,
  });
}
