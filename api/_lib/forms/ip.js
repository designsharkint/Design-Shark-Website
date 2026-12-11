/**
 * The visitor's IP for rate limiting. Vercel sets x-real-ip itself. A client can
 * prepend anything to x-forwarded-for, so the fallback is its LAST entry (the one
 * the nearest proxy appended), never the first.
 * @param {Headers} headers
 * @returns {string | undefined}
 */
export function clientIp(headers) {
  const real = headers.get('x-real-ip')?.trim();
  if (real) return real;
  const parts = (headers.get('x-forwarded-for') ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length ? parts[parts.length - 1] : undefined;
}
