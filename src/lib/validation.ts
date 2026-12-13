import { z } from 'zod';

export const optionalPhoneSchema = z
  .string()
  .trim()
  .max(40, 'Phone number is too long')
  .regex(/^$|^[+\d\s().-]{5,40}$/, 'Please enter a valid phone number');

export const optionalEmailSchema = z
  .string()
  .trim()
  .max(180, 'Email address is too long')
  .email('Please enter a valid email address')
  .or(z.literal(''));

export const deleteByUuidQuerySchema = z
  .object({
    id: z.string().trim().uuid('Valid UUID id is required'),
  })
  .strict();

export const posAddItemSchema = z
  .object({
    menuItemId: z.string().uuid().nullable().optional(),
    name: z.string().trim().max(140).nullable().optional(),
    unitPrice: z.coerce.number().min(0).max(999999).nullable().optional(),
    quantity: z.coerce.number().int().min(1).max(99).default(1),
    notes: z.string().trim().max(240).nullable().optional().default(''),
  })
  .strict();

export function formatZodError(error: z.ZodError, fallback = 'Invalid request input'): string {
  const first = error.issues[0];
  if (!first) return fallback;
  if (first.code === 'unrecognized_keys' && 'keys' in first && Array.isArray(first.keys)) {
    return `Unexpected field(s): ${first.keys.join(', ')}`;
  }
  return first.message || fallback;
}
