import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authorizeRole } from '@/lib/authGuard';
import { sendTransactionalEmail } from '@/lib/emailService';
import { PLAN_META, normalizePlan } from '@/lib/plans';

const upgradeRequestSchema = z
  .object({
    targetPlan: z.enum(['starter', 'professional', 'ultimate']),
    feature: z.string().trim().max(80).optional().default(''),
    restaurantName: z.string().trim().max(120).optional(),
  })
  .strict();

export async function POST(request: NextRequest) {
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;

  try {
    const raw = await request.json();
    const parsed = upgradeRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid upgrade request' },
        { status: 400 }
      );
    }

    const { targetPlan, feature, restaurantName } = parsed.data;
    const currentPlan = normalizePlan(guard.restaurant.subscription_plan);
    const targetMeta = PLAN_META[targetPlan];
    const venueName = restaurantName || guard.restaurant.name;

    await sendTransactionalEmail({
      to: 'hello@ourtablo.com',
      subject: `OurTablo Upgrade Request: ${venueName} -> ${targetMeta.nameEn}`,
      businessName: 'OurTablo Upgrades',
      replyTo: guard.restaurant.owner_email || undefined,
      html: `
        <div style="font-family:sans-serif;max-width:540px;padding:16px;">
          <h2 style="color:#EA580C;margin:0 0 12px;">Plan Upgrade Request</h2>
          <p><strong>Restaurant:</strong> ${venueName} (<code>/${guard.restaurant.slug}</code>)</p>
          <p><strong>Current Plan:</strong> ${PLAN_META[currentPlan].nameEn}</p>
          <p><strong>Requested Plan:</strong> ${targetMeta.nameEn} (${targetMeta.priceDisplayEn})</p>
          ${feature ? `<p><strong>Triggered from feature:</strong> ${feature}</p>` : ''}
          <p><strong>Owner Email:</strong> ${guard.restaurant.owner_email || 'N/A'}</p>
        </div>
      `,
    }).catch(() => undefined);

    return NextResponse.json({
      ok: true,
      targetPlan,
      message: `Upgrade request sent to hello@ourtablo.com for ${targetMeta.nameEn}.`,
    });
  } catch {
    return NextResponse.json({ error: 'Malformed request body' }, { status: 400 });
  }
}
