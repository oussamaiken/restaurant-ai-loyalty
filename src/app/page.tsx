import { getAuthenticatedOwnerContext } from '@/lib/admin-auth';
import { SalesLandingClient } from '@/components/SalesLandingClient';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const ctx = await getAuthenticatedOwnerContext();

  return (
    <SalesLandingClient
      isAuthenticated={Boolean(ctx)}
      userEmail={ctx?.userEmail || ''}
      hasRestaurant={Boolean(ctx?.restaurant)}
      hasActiveAccess={Boolean(ctx?.hasActiveAccess)}
    />
  );
}
