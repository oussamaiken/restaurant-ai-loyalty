import crypto from 'crypto';

export const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const ALLOWED_BUCKET_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export type ValidUploadMimeType = (typeof ALLOWED_BUCKET_MIME_TYPES)[number];
export type ValidUploadExtension = 'jpg' | 'png' | 'webp' | 'pdf';

export interface ValidatedUpload {
  ok: true;
  buffer: Buffer;
  mimeType: ValidUploadMimeType;
  ext: ValidUploadExtension;
  size: number;
}

export interface RejectedUpload {
  ok: false;
  error: string;
}

const BLOCKED_CLIENT_MIME_PATTERNS = [
  'svg',
  'html',
  'xml',
  'javascript',
  'ecmascript',
  'x-msdownload',
  'x-executable',
  'x-sh',
  'x-bat',
];

function detectMagicMimeType(
  buf: Buffer
): { mimeType: ValidUploadMimeType; ext: ValidUploadExtension } | null {
  if (buf.length < 4) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mimeType: 'image/jpeg', ext: 'jpg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mimeType: 'image/png', ext: 'png' };
  }

  // WebP: RIFF....WEBP
  if (
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return { mimeType: 'image/webp', ext: 'webp' };
  }

  // PDF: %PDF-
  if (buf.length >= 5 && buf.toString('ascii', 0, 5) === '%PDF-') {
    return { mimeType: 'application/pdf', ext: 'pdf' };
  }

  return null;
}

function hasDangerousTextOrExecutablePrefix(buf: Buffer): boolean {
  if (buf.length >= 2) {
    // Windows PE / DOS executable ("MZ"), ELF ("\x7fELF"), Shebang ("#!")
    if (
      (buf[0] === 0x4d && buf[1] === 0x5a) ||
      (buf.length >= 4 && buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46) ||
      (buf[0] === 0x23 && buf[1] === 0x21)
    ) {
      return true;
    }
  }

  const headText = buf.subarray(0, Math.min(buf.length, 512)).toString('utf8').trimStart().toLowerCase();
  if (
    headText.startsWith('<svg') ||
    headText.startsWith('<?xml') ||
    headText.startsWith('<!doctype') ||
    headText.startsWith('<html') ||
    headText.startsWith('<script')
  ) {
    return true;
  }

  return false;
}

/**
 * Validates an uploaded File on the server by checking size (<= 5MB), blocking
 * SVG/HTML/executable payloads, and inspecting actual file magic bytes.
 */
export async function validateUploadedFile(
  file: File,
  options?: { allowPdf?: boolean; maxBytes?: number }
): Promise<ValidatedUpload | RejectedUpload> {
  const maxBytes = options?.maxBytes ?? MAX_UPLOAD_SIZE_BYTES;
  const allowPdf = Boolean(options?.allowPdf);

  if (file.size <= 0) {
    return { ok: false, error: 'Uploaded file is empty.' };
  }
  if (file.size > maxBytes) {
    return { ok: false, error: 'File exceeds the 5 MB maximum upload limit.' };
  }

  const declaredMime = (file.type || '').toLowerCase();
  if (BLOCKED_CLIENT_MIME_PATTERNS.some((pattern) => declaredMime.includes(pattern))) {
    return {
      ok: false,
      error: 'SVG, HTML, and executable files are not permitted.',
    };
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  if (buffer.byteLength <= 0 || buffer.byteLength > maxBytes) {
    return { ok: false, error: 'File exceeds the 5 MB maximum upload limit.' };
  }

  if (hasDangerousTextOrExecutablePrefix(buffer)) {
    return {
      ok: false,
      error: 'SVG, HTML, XML, and executable files are rejected.',
    };
  }

  const detected = detectMagicMimeType(buffer);
  if (!detected) {
    return {
      ok: false,
      error: allowPdf
        ? 'Unsupported file content. Allowed types: JPEG, PNG, WebP, or PDF.'
        : 'Unsupported image content. Allowed types: JPEG, PNG, or WebP.',
    };
  }

  if (detected.mimeType === 'application/pdf' && !allowPdf) {
    return {
      ok: false,
      error: 'PDF uploads are only permitted for supplier invoices and receipts.',
    };
  }

  return {
    ok: true,
    buffer,
    mimeType: detected.mimeType,
    ext: detected.ext,
    size: buffer.byteLength,
  };
}

/**
 * Generates a collision-resistant server-controlled UUID filename, never using raw user filenames.
 */
export function generateSafeUploadFilename(
  prefix: string,
  ext: ValidUploadExtension
): string {
  const safePrefix = prefix.replace(/[^a-z0-9_-]/gi, '') || 'file';
  return `${safePrefix}-${crypto.randomUUID()}.${ext}`;
}
