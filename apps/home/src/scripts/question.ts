export type Validation = { ok: true; text: string } | { ok: false; reason: 'short' | 'long' };

export function validateQuestion(text: string): Validation {
  const t = text.trim();
  if (t.length < 3) return { ok: false, reason: 'short' };
  if (t.length > 600) return { ok: false, reason: 'long' };
  return { ok: true, text: t };
}
