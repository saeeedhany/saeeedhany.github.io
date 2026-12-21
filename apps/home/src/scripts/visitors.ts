export interface Visit {
  number: number;
  today: number;
  countries: number;
  prev: { country: string | null; at: string } | null;
}

export function isVisit(v: unknown): v is Visit {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  const n = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x >= 0;
  if (!n(o.number) || !n(o.today) || !n(o.countries)) return false;
  if (o.prev === null) return true;
  const p = o.prev as Record<string, unknown> | undefined;
  return !!p && typeof p.at === 'string' && (p.country === null || typeof p.country === 'string');
}

export function relTime(at: string, now: Date): string {
  const t = Date.parse(at);
  if (Number.isNaN(t)) return '';
  const s = Math.max(0, (now.getTime() - t) / 1000);
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return m === 1 ? '1 minute ago' : `${m} minutes ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return h === 1 ? 'an hour ago' : `${h} hours ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}

const names = typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames('en', { type: 'region', fallback: 'none' }) : null;

export function countryName(code: string | null): string | null {
  if (!names || !code || !/^[A-Z]{2}$/.test(code)) return null;
  try {
    return names.of(code) ?? null;
  } catch {
    return null;
  }
}

export function visitLines(v: Visit, now: Date) {
  let prev: string[];
  if (!v.prev) prev = ['before you: no one yet'];
  else {
    const when = relTime(v.prev.at, now);
    const where = countryName(v.prev.country);
    prev = where ? ['before you: someone from ', where, `, ${when}`] : [`before you: someone, ${when}`];
  }
  return { number: v.number.toLocaleString('en'), numberAr: v.number.toLocaleString('ar-EG'), prev, today: v.today, countries: v.countries };
}

export const hereLine = (n: number): string => (n <= 1 ? 'just you here now' : `${n} here now`);
