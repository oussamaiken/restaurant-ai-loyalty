import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAuthenticatedOwnerContext } from '@/lib/admin-auth';
import { getStripeClient, syncStripeSubscriptionToDatabase } from '@/lib/stripe';
import { normalizeBusinessCategory } from '@/lib/industryPresets';
import { OnboardingWizardClient } from '@/components/onboarding/OnboardingWizardClient';

export const dynamic = 'force-dynamic';

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string; session_id?: string; category?: string }>;
}) {
  const [ctx, params] = await Promise.all([
    getAuthenticatedOwnerContext(),
    searchParams,
  ]);

  if (!ctx) {
    redirect('/login');
  }

  let hasActiveAccess = ctx.hasActiveAccess;
  let initialCategory = normalizeBusinessCategory(params.category);

  // Immediately reconcile Stripe Checkout session if returning from Stripe before webhook arrives
  if (params.session_id) {
    const stripe = getStripeClient();
    if (stripe) {
      try {
        const session = await stripe.checkout.sessions.retrieve(params.session_id, {
          expand: ['subscription'],
        });
        const sessionCategory = session.metadata?.business_category;
        if (!params.category && sessionCategory) {
          initialCategory = normalizeBusinessCategory(sessionCategory);
        }
        const sessionOwner = session.client_reference_id || session.metadata?.user_id;
        if (!hasActiveAccess && sessionOwner === ctx.userId) {
          const admin = createAdminClient();
          const subObj =
            typeof session.subscription === 'string'
              ? await stripe.subscriptions.retrieve(session.subscription)
              : session.subscription;

          if (subObj) {
            await syncStripeSubscriptionToDatabase(admin, subObj, ctx.userId);
            if (subObj.status === 'active' || subObj.status === 'trialing') {
              hasActiveAccess = true;
            }
          } else if (session.payment_status === 'paid') {
            await admin.from('subscriptions').upsert(
              {
                user_id: ctx.userId,
                stripe_customer_id:
                  typeof session.customer === 'string'
                    ? session.customer
                    : session.customer?.id || null,
                plan_tier: 'single_restaurant',
                status: 'active',
                max_restaurants: 1,
              },
              { onConflict: 'user_id' }
            );
            hasActiveAccess = true;
          }
        }
      } catch (err) {
        console.error('[Onboarding] Could not reconcile Stripe checkout session:', err);
      }
    }
  }

  if (!hasActiveAccess) {
    redirect('/pricing');
  }

  if (ctx.restaurant && !ctx.canCreateRestaurant) {
    redirect('/admin');
  }

  return (
    <OnboardingWizardClient
      userEmail={ctx.userEmail}
      checkoutSuccess={params.checkout === 'success'}
      initialCategory={initialCategory}
    />
  );
}
