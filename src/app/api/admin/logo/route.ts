import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getAuthenticatedOwnerContext } from '@/lib/admin-auth';
import type { Restaurant } from '@/types/database';

const BUCKET_NAME = 'restaurant-logos';
const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB
const ALLOWED_MIME_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
};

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
    const rawKind = String(formData.get('kind') || 'logo').toLowerCase();
    const kind =
      rawKind === 'cover'
        ? 'cover'
        : rawKind === 'menu'
          ? 'menu'
          : rawKind === 'receipt'
            ? 'receipt'
            : rawKind === 'stamp_bg'
              ? 'stamp_bg'
              : 'logo';

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Please choose an image file to upload' }, { status: 400 });
    }

    const ext = ALLOWED_MIME_TYPES[file.type.toLowerCase()];
    if (!ext) {
      return NextResponse.json(
        { error: 'Unsupported image type. Please upload PNG, JPG, WebP, GIF, or SVG.' },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: 'Image must be 4 MB or smaller.' },
        { status: 400 }
      );
    }

    const admin = createAdminClient();

    const { data: bucket } = await admin.storage.getBucket(BUCKET_NAME);
    if (!bucket) {
      const { error: createBucketError } = await admin.storage.createBucket(BUCKET_NAME, {
        public: true,
        fileSizeLimit: MAX_FILE_SIZE_BYTES,
        allowedMimeTypes: Object.keys(ALLOWED_MIME_TYPES),
      });
      if (createBucketError) {
        console.error('[API /admin/logo] Bucket creation error:', createBucketError);
        return NextResponse.json(
          { error: `Could not prepare image storage: ${createBucketError.message}` },
          { status: 500 }
        );
      }
    }

    const arrayBuffer = await file.arrayBuffer();
    const folder = ctx.restaurant ? ctx.restaurant.id : `drafts/${ctx.userId}`;
    const filePath = `${folder}/${kind}-${Date.now()}.${ext}`;

    let { error: uploadError } = await admin.storage
      .from(BUCKET_NAME)
      .upload(filePath, Buffer.from(arrayBuffer), {
        contentType: file.type,
        upsert: true,
      });

    if (
      uploadError &&
      uploadError.message?.toLowerCase().includes('mime')
    ) {
      await admin.storage.updateBucket(BUCKET_NAME, {
        public: true,
        fileSizeLimit: MAX_FILE_SIZE_BYTES,
        allowedMimeTypes: Object.keys(ALLOWED_MIME_TYPES),
      });
      const retry = await admin.storage
        .from(BUCKET_NAME)
        .upload(filePath, Buffer.from(arrayBuffer), {
          contentType: file.type,
          upsert: true,
        });
      uploadError = retry.error;
    }

    if (uploadError) {
      console.error('[API /admin/logo] Upload error:', uploadError);
      return NextResponse.json(
        { error: `Failed to upload image: ${uploadError.message}` },
        { status: 500 }
      );
    }

    const {
      data: { publicUrl },
    } = admin.storage.from(BUCKET_NAME).getPublicUrl(filePath);

    if (kind === 'menu' || kind === 'receipt' || kind === 'stamp_bg') {
      return NextResponse.json({ image_url: publicUrl });
    }

    if (!ctx.restaurant) {
      return NextResponse.json({
        logo_url: kind === 'logo' ? publicUrl : '',
        cover_image_url: kind === 'cover' ? publicUrl : '',
        restaurant: null,
      });
    }

    const updateFields =
      kind === 'cover' ? { cover_image_url: publicUrl } : { logo_url: publicUrl };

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
      restaurant: updatedRestaurant,
    });
  } catch (err) {
    console.error('[API /admin/logo] Unexpected error:', err);
    return NextResponse.json({ error: 'Invalid upload request' }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const ctx = await getAuthenticatedOwnerContext();
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!ctx.restaurant) {
    return NextResponse.json({ error: 'Restaurant not found' }, { status: 404 });
  }

  const kind = request.nextUrl.searchParams.get('kind') === 'cover' ? 'cover' : 'logo';
  const updateFields = kind === 'cover' ? { cover_image_url: '' } : { logo_url: '' };

  const admin = createAdminClient();
  const { data: updatedRestaurant, error } = await admin
    .from('restaurants')
    .update(updateFields)
    .eq('id', ctx.restaurant.id)
    .eq('owner_id', ctx.userId)
    .select('*')
    .single<Restaurant>();

  if (error || !updatedRestaurant) {
    return NextResponse.json({ error: 'Failed to remove image' }, { status: 500 });
  }

  return NextResponse.json({ restaurant: updatedRestaurant });
}
