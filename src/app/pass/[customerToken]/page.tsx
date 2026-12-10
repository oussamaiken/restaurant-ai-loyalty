import { notFound } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { env } from '@/lib/env';
import { DigitalPassClient } from '@/components/customer/DigitalPassClient';
import { VenueLanguageScope } from '@/lib/i18n';
import type { Customer, PublicRestaurant, Reward } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function CustomerPassPage({
  params,
}: {
  params: Promise<{ customerToken: string }>;
}) {
  const { customerToken } = await params;
  const supabase = createAdminClient();

  const { data: customer } = await supabase
    .from('customers')
    .select('*')
    .eq('access_token', customerToken)
    .maybeSingle<Customer>();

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

  // Expire overdue active rewards
  await supabase
    .from('rewards')
    .update({ status: 'expired' })
    .eq('customer_id', customer.id)
    .eq('status', 'active')
    .lte('expires_at', new Date().toISOString());

  const { data: rewards } = await supabase
    .from('rewards')
    .select('*')
    .eq('customer_id', customer.id)
    .order('created_at', { ascending: false });

  const referralUrl = `${env.appUrl()}/r/${restaurant.slug}?ref=${customer.referral_code}`;

  return (
    <VenueLanguageScope defaultLanguage={restaurant.default_language}>
      <DigitalPassClient
        customer={customer}
        restaurant={restaurant}
        rewards={(rewards as Reward[]) ?? []}
        referralUrl={referralUrl}
      />
    </VenueLanguageScope>
  );
}
