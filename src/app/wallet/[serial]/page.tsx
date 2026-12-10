import { notFound } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { WalletPassViewClient } from '@/components/loyalty/WalletPassViewClient';
import { VenueLanguageScope } from '@/lib/i18n';
import type { Customer, PublicRestaurant, Reward } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function WalletPassPage({
  params,
}: {
  params: Promise<{ serial: string }>;
}) {
  const { serial } = await params;
  const decodedSerial = decodeURIComponent(serial).trim();
  const supabase = createAdminClient();

  let { data: customer } = await supabase
    .from('customers')
    .select('*')
    .eq('wallet_pass_serial', decodedSerial)
    .maybeSingle<Customer>();

  if (!customer) {
    const { data: byToken } = await supabase
      .from('customers')
      .select('*')
      .eq('access_token', decodedSerial)
      .maybeSingle<Customer>();
    customer = byToken ?? null;
  }

  if (!customer) {
    notFound();
  }

  const { data: restaurant } = await supabase
    .from('public_restaurants')
    .select('*')
    .eq('id', customer.restaurant_id)
    .maybeSingle<PublicRestaurant>();

  if (!restaurant) {
    notFound();
  }

  const { data: rewards } = await supabase
    .from('rewards')
    .select('*')
    .eq('customer_id', customer.id)
    .order('created_at', { ascending: false });

  return (
    <VenueLanguageScope defaultLanguage={restaurant.default_language}>
      <WalletPassViewClient
        customer={customer}
        restaurant={restaurant}
        rewards={(rewards as Reward[]) ?? []}
      />
    </VenueLanguageScope>
  );
}
