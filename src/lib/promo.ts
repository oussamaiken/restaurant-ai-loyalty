import 'server-only';

import crypto from 'crypto';
import { env } from '@/lib/env';

const PROMO_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Excludes 0, O, 1, I, L

/**
 * Generates an unambiguous uppercase alphanumeric string of the given length.
 */
export function randomCodeSegment(length: number): string {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += PROMO_ALPHABET[bytes[i] % PROMO_ALPHABET.length];
  }
  return out;
}

/**
 * Generates a unique promo code such as APP-8X92, WIN-8X92, or BDAY-9K4M.
 */
export function generatePromoCode(prefix: 'APP' | 'BDAY' | 'REF' | 'WIN' = 'APP'): string {
  return `${prefix}-${randomCodeSegment(4)}`;
}

/**
 * Generates a customer's personal referral code (e.g., ALEX-7K9M).
 */
export function generateReferralCode(fullName: string): string {
  const cleanName = fullName
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4)
    .padEnd(3, 'R');
  return `${cleanName}-${randomCodeSegment(4)}`;
}

/**
 * Generates a cryptographically strong URL-safe access token for /pass/[customerToken].
 */
export function generateAccessToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

/**
 * Generates a unique Wallet Pass serial code (e.g., VL-8K4M92PX).
 */
export function generateWalletSerial(): string {
  return `VL-${randomCodeSegment(8)}`;
}

/**
 * Normalizes a country dialing code and local phone number into E.164 format.
 */
export function normalizePhone(countryCode: string, rawPhone: string): string {
  const trimmed = rawPhone.trim();
  if (trimmed.startsWith('+')) {
    const digits = trimmed.replace(/\D/g, '');
    return `+${digits}`;
  }
  const ccDigits = countryCode.replace(/\D/g, '') || '1';
  const localDigits = trimmed.replace(/\D/g, '').replace(/^0+/, '');
  return `+${ccDigits}${localDigits}`;
}

/**
 * Validates that a month/day pair is calendar-valid (allows Feb 29).
 */
export function isValidMonthDay(month: number, day: number): boolean {
  if (!Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (month < 1 || month > 12 || day < 1) return false;
  const maxDays = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= maxDays[month - 1];
}

function getStaffSecret(): string {
  const secret = env.staffSessionSecret();
  if (!secret) {
    throw new Error('Missing STAFF_SESSION_SECRET environment variable');
  }
  return secret;
}

export function getStaffCookieName(slug: string): string {
  return `staff_session_${slug.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}`;
}

/**
 * Creates an HMAC-SHA256 signed staff session token valid for 12 hours.
 */
export function signStaffSession(restaurantId: string, ttlSeconds = 12 * 60 * 60): string {
  const expiresAt = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${restaurantId}.${expiresAt}`;
  const sig = crypto.createHmac('sha256', getStaffSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

/**
 * Verifies an HMAC-SHA256 signed staff session token for the given restaurantId.
 */
export function verifyStaffSession(token: string | undefined, expectedRestaurantId: string): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;

  const [restaurantId, expiresAtStr, providedSig] = parts;
  if (restaurantId !== expectedRestaurantId) return false;

  const expiresAt = Number(expiresAtStr);
  if (!Number.isFinite(expiresAt) || expiresAt < Math.floor(Date.now() / 1000)) {
    return false;
  }

  const payload = `${restaurantId}.${expiresAtStr}`;
  const expectedSig = crypto.createHmac('sha256', getStaffSecret()).update(payload).digest('base64url');

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const SCRYPT_PREFIX = 'scrypt$';

/**
 * Hashes a staff PIN with a random 16-byte salt using Node's built-in crypto.scryptSync.
 */
export function hashPinScrypt(rawPin: string): string {
  const clean = rawPin.trim();
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(clean, salt, 64).toString('hex');
  return `${SCRYPT_PREFIX}${salt}$${derived}`;
}

/**
 * Constant-time string comparison for 4-digit staff PIN verification.
 */
export function verifyPinConstantTime(inputPin: string, storedPin: string): boolean {
  const a = Buffer.from(inputPin.trim());
  const b = Buffer.from(storedPin.trim());
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Verifies an input PIN against a salted scrypt hash (with timingSafeEqual)
 * or falls back to constant-time comparison for legacy 4-digit venue PINs.
 */
export function verifyPinHash(inputPin: string, storedValue: string): boolean {
  const cleanInput = inputPin.trim();
  const cleanStored = storedValue.trim();
  if (!cleanInput || !cleanStored) return false;

  if (cleanStored.startsWith(SCRYPT_PREFIX)) {
    const parts = cleanStored.split('$');
    if (parts.length !== 3) return false;
    const [, salt, storedHex] = parts;
    if (!salt || !storedHex) return false;
    try {
      const derived = crypto.scryptSync(cleanInput, salt, 64);
      const expected = Buffer.from(storedHex, 'hex');
      if (derived.length !== expected.length) return false;
      return crypto.timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  }

  return verifyPinConstantTime(cleanInput, cleanStored);
}
