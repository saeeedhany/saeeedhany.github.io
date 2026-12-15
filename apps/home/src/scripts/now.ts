import { isArabic } from './answers.ts';
import type { Line } from './previews.ts';

export function readNow(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const v = (body as { now?: unknown }).now;
  if (typeof v !== 'string') return null;
  const text = v.replace(/\s+/g, ' ').trim().replace(/\.+$/, '').trim();
  return text && text.length <= 200 ? text : null;
}

export function nowLine(text: string): Line {
  return isArabic(text) ? { k: 'now', v: text, lang: 'ar' } : { k: 'now', v: text };
}
