export function readHere(v: unknown): number | null {
  const n = v && typeof v === 'object' ? (v as { here?: unknown }).here : null;
  return typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : null;
}
