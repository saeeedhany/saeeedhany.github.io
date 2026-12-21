export function readStars(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const [k, n] of Object.entries(v)) if (typeof n === 'number' && Number.isInteger(n) && n > 0) out[k] = n;
  return out;
}
