import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAuthenticatedOwnerContext } from '@/lib/admin-auth';
import { authorizeRole } from '@/lib/authGuard';
import {
  ALLOWED_BUCKET_MIME_TYPES,
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_UPLOAD_SIZE_BYTES,
  generateSafeUploadFilename,
  validateUploadedFile,
} from '@/lib/validateUpload';
import type { Restaurant } from '@/types/database';

const LOGOS_BUCKET = 'restaurant-logos';
const RECEIPTS_BUCKET = 'receipts';

export async function POST(request: NextRequest) {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!ctx.restaurant && !ctx.hasActiveAccess) {
    return NextResponse.json(
      { error: 'An active subscription or restaurant profile is required to upload images.' },
      { status: 403 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file');
    const kindParsed = z
      .enum(['logo', 'cover', 'reservation_bg', 'menu', 'receipt', 'stamp_bg'])
      .optional()
      .default('logo')
      .safeParse(formData.get('kind') ? String(formData.get('kind')).toLowerCase() : undefined);
    if (!kindParsed.success) {
      return NextResponse.json({ error: 'Invalid upload kind' }, { status: 400 });
    }
    const kind = kindParsed.data;

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Please choose a file to upload' }, { status: 400 });
    }

    const validated = await validateUploadedFile(file, {
      allowPdf: kind === 'receipt',
      maxBytes: MAX_UPLOAD_SIZE_BYTES,
    });
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }

    const admin = createAdminClient();
    const isPrivateReceipt = kind === 'receipt';
    const targetBucket = isPrivateReceipt ? RECEIPTS_BUCKET : LOGOS_BUCKET;
    const bucketMimeTypes = isPrivateReceipt
      ? [...ALLOWED_BUCKET_MIME_TYPES]
      : [...ALLOWED_IMAGE_MIME_TYPES];

    const { data: bucket } = await admin.storage.getBucket(targetBucket);
    if (!bucket) {
      const { error: createBucketError } = await admin.storage.createBucket(targetBucket, {
        public: !isPrivateReceipt,
        fileSizeLimit: MAX_UPLOAD_SIZE_BYTES,
        allowedMimeTypes: bucketMimeTypes,
      });
      if (createBucketError) {
        console.error('[API /admin/logo] Bucket creation error:', createBucketError);
        return NextResponse.json(
          { error: 'Could not prepare file storage' },
          { status: 500 }
        );
      }
    }

    const folder = ctx.restaurant ? ctx.restaurant.id : `drafts/${ctx.userId}`;
    const filePath = `${folder}/${generateSafeUploadFilename(kind, validated.ext)}`;

    let { error: uploadError } = await admin.storage
      .from(targetBucket)
      .upload(filePath, validated.buffer, {
        contentType: validated.mimeType,
        upsert: false,
      });

    if (
      uploadError &&
      uploadError.message?.toLowerCase().includes('mime')
    ) {
      await admin.storage.updateBucket(targetBucket, {
        public: !isPrivateReceipt,
        fileSizeLimit: MAX_UPLOAD_SIZE_BYTES,
        allowedMimeTypes: bucketMimeTypes,
      });
      const retry = await admin.storage
        .from(targetBucket)
        .upload(filePath, validated.buffer, {
          contentType: validated.mimeType,
          upsert: false,
        });
      uploadError = retry.error;
    }

    if (uploadError) {
      console.error('[API /admin/logo] Upload error:', uploadError);
      return NextResponse.json(
        { error: 'Failed to upload file' },
        { status: 500 }
      );
    }

    let publicUrl = '';
    if (isPrivateReceipt) {
      const { data: signedData, error: signedError } = await admin.storage
        .from(targetBucket)
        .createSignedUrl(filePath, 60 * 60 * 24 * 7);

      if (signedError || !signedData?.signedUrl) {
        console.error('[API /admin/logo] Signed URL generation error:', signedError);
        return NextResponse.json(
          { error: 'Failed to generate secure file URL' },
          { status: 500 }
        );
      }
      publicUrl = signedData.signedUrl;
    } else {
      publicUrl = admin.storage.from(targetBucket).getPublicUrl(filePath).data.publicUrl;
    }

    if (kind === 'menu' || kind === 'receipt' || kind === 'stamp_bg') {
      return NextResponse.json({ image_url: publicUrl });
    }

    if (!ctx.restaurant) {
      return NextResponse.json({
        logo_url: kind === 'logo' ? publicUrl : '',
        cover_image_url: kind === 'cover' ? publicUrl : '',
        reservation_bg_url: kind === 'reservation_bg' ? publicUrl : '',
        restaurant: null,
      });
    }

    const updateFields =
      kind === 'cover'
        ? { cover_image_url: publicUrl }
        : kind === 'reservation_bg'
          ? { reservation_bg_url: publicUrl }
          : { logo_url: publicUrl };

    const { data: updatedRestaurant, error: updateError } = await admin
      .from('restaurants')
      .update(updateFields)
      .eq('id', ctx.restaurant.id)
      .eq('owner_id', ctx.userId)
      .select('*')
      .single<Restaurant>();

    if (updateError || !updatedRestaurant) {
      return NextResponse.json(
        { error: 'Image uploaded, but failed to save profile URL' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      logo_url: kind === 'logo' ? publicUrl : updatedRestaurant.logo_url,
      cover_image_url: kind === 'cover' ? publicUrl : updatedRestaurant.cover_image_url,
      reservation_bg_url:
        kind === 'reservation_bg' ? publicUrl : updatedRestaurant.reservation_bg_url ?? '',
      restaurant: updatedRestaurant,
    });
  } catch (err) {
    console.error('[API /admin/logo] Unexpected error:', err);
    return NextResponse.json({ error: 'Invalid upload request' }, { status: 400 });
  }
}

const deleteLogoQuerySchema = z
  .object({
    kind: z.enum(['logo', 'cover', 'reservation_bg']).optional().default('logo'),
  })
  .strict();

export async function DELETE(request: NextRequest) {
  const guard = await authorizeRole(request, null, ['owner', 'manager']);
  if ('error' in guard) return guard.error;

  const parsedQuery = deleteLogoQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams.entries())
  );
  if (!parsedQuery.success) {
    return NextResponse.json({ error: 'Invalid logo delete parameter' }, { status: 400 });
  }

  const kind = parsedQuery.data.kind;
  const updateFields =
    kind === 'cover'
      ? { cover_image_url: '' }
      : kind === 'reservation_bg'
        ? { reservation_bg_url: null }
        : { logo_url: '' };

  const admin = createAdminClient();
  const { data: updatedRestaurant, error } = await admin
    .from('restaurants')
    .update(updateFields)
    .eq('id', guard.restaurantId)
    .select('*')
    .single<Restaurant>();

  if (error || !updatedRestaurant) {
    return NextResponse.json({ error: 'Failed to remove image' }, { status: 500 });
  }

  return NextResponse.json({ restaurant: updatedRestaurant });
}
