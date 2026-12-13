import { z } from 'zod';

export const uuidSchema = z.string().trim().uuid();

export const slugSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[a-zA-Z0-9_-]+$/);

export const safeCodeSchema = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .regex(/^[a-zA-Z0-9_-]+$/);

/**
 * Validates and normalizes an incoming UUID parameter or query string value.
 * Returns null if missing or invalid.
 */
export function parseUuidParam(value: string | null | undefined): string | null {
  if (!value) return null;
  const parsed = uuidSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/**
 * Validates a business slug parameter (alphanumeric, hyphen, underscore, max 120 chars).
 */
export function parseSlugParam(value: string | null | undefined): string | null {
  if (!value) return null;
  const parsed = slugSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/**
 * Validates a short lookup code/token (tracking code, booking ref, reward code, pass token).
 */
export function parseSafeCodeParam(
  value: string | null | undefined,
  minLength = 1,
  maxLength = 128
): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (trimmed.length < minLength || trimmed.length > maxLength) return null;
  const parsed = safeCodeSchema.safeParse(trimmed);
  return parsed.success ? parsed.data : null;
}

/**
 * Strips special PostgREST filter syntax characters (`,`, `(`, `)`, `%`, `_`, `\`)
 * before using a user search string inside `.ilike()` or `.or()` filters.
 */
export function sanitizePostgrestSearch(
  raw: string | null | undefined,
  maxLength = 100
): string {
  if (!raw) return '';
  return raw
    .replace(/[,()%_\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}
