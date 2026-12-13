export type Lang = 'en' | 'ar';

const RATE: Record<Lang, number> = { en: 200, ar: 160 };

export function readingMinutes(body: string, lang: Lang): number {
  const words = body.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / RATE[lang]));
}

export function minutesLabel(n: number, lang: Lang): string {
  if (lang === 'en') return `${n} min`;
  if (n === 1) return 'دقيقة';
  if (n === 2) return 'دقيقتان';
  const num = n.toLocaleString('ar-EG');
  return n <= 10 ? `${num} دقائق` : `${num} دقيقة`;
}

export const shortDate = (d: Date): string =>
  d.toLocaleDateString('en', { month: 'short', day: '2-digit', timeZone: 'UTC' });

export const longDate = (d: Date): string =>
  d.toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export const slugOf = (id: string): string => id.split('/').pop() ?? id;

const newestFirst = <T extends { date: Date }>(a: T, b: T) => b.date.getTime() - a.date.getTime();

export function byYear<T extends { date: Date }>(posts: T[]): { year: number; posts: T[] }[] {
  const groups = new Map<number, T[]>();
  for (const p of [...posts].sort(newestFirst)) {
    const y = p.date.getUTCFullYear();
    groups.set(y, [...(groups.get(y) ?? []), p]);
  }
  return [...groups].map(([year, list]) => ({ year, posts: list }));
}

export function neighbors<T extends { id: string; date: Date }>(posts: T[], id: string): { older: T | null; newer: T | null } {
  const sorted = [...posts].sort(newestFirst);
  const i = sorted.findIndex((p) => p.id === id);
  if (i < 0) return { older: null, newer: null };
  return { older: sorted[i + 1] ?? null, newer: sorted[i - 1] ?? null };
}

export function metaParts(p: { date: Date; minutes: number; tags: string[] }): string[] {
  const parts = [longDate(p.date), `${p.minutes} min read`];
  if (p.tags.length) parts.push(p.tags.slice(0, 2).join(', '));
  return parts;
}
