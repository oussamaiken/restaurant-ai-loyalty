import { getAuthenticatedOwnerContext } from '@/lib/admin-auth';
import { PricingPageClient } from '@/components/PricingPageClient';

export const dynamic = 'force-dynamic';

export default async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string }>;
}) {
  const [ctx, params] = await Promise.all([getAuthenticatedOwnerContext(), searchParams]);

  return (
    <PricingPageClient
      isAuthenticated={Boolean(ctx)}
      userEmail={ctx?.userEmail || ''}
      hasRestaurant={Boolean(ctx?.restaurant)}
      hasActiveAccess={Boolean(ctx?.hasActiveAccess)}
      checkoutCanceled={params.checkout === 'canceled'}
    />
  );
}
