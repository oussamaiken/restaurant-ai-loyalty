/**
 * Sanitizes user-submitted text before database persistence to prevent stored XSS.
 * - Removes null bytes and control characters
 * - Strips `<script>`, `<style>`, and all remaining HTML tags (`<...>`)
 * - Removes `javascript:`, `vbscript:`, and `data:` URI protocols
 * - Trims surrounding whitespace and caps string length
 */
export function sanitizeText(
  input: string | null | undefined,
  maxLength = 500
): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/(?:j\s*a\s*v\s*a\s*s\s*c\s*r\s*i\s*p\s*t|v\s*b\s*s\s*c\s*r\s*i\s*p\s*t|d\s*a\s*t\s*a)\s*:/gi, '')
    .trim()
    .slice(0, maxLength);
}
