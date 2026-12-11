/**
 * In-memory, per-instance limiter. Weak on serverless (each instance has its own
 * memory), so the durable layer is a Vercel Firewall rule. Returns true while allowed.
 * @param {number} limit
 * @param {number} windowMs
 * @param {() => number} [now]
 * @returns {(key: string) => boolean}
 */
export function createRateLimiter(limit, windowMs, now = Date.now) {
  /** @type {Map<string, number[]>} */
  const hits = new Map();
  return (key) => {
    const t = now();
    const recent = (hits.get(key) ?? []).filter((at) => t - at < windowMs);
    if (recent.length >= limit) {
      hits.set(key, recent);
      return false;
    }
    recent.push(t);
    hits.set(key, recent);
    // Keep the map from growing without bound on a long-lived instance.
    if (hits.size > 5_000) {
      for (const [k, v] of hits) if (v.every((at) => t - at >= windowMs)) hits.delete(k);
    }
    return true;
  };
}
