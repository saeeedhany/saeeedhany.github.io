export interface Day {
  date: string;
  level: 0 | 1 | 2 | 3 | 4;
  count: number;
}

export interface Calendar {
  days: Day[];
  total: number;
}

let pending: Promise<Calendar | null> | null = null;

export function getContributions(user: string): Promise<Calendar | null> {
  pending ??= load(user);
  return pending;
}

async function load(user: string): Promise<Calendar | null> {
  if (process.env.SAEED_OFFLINE) return null;
  try {
    const res = await fetch(`https://github.com/users/${encodeURIComponent(user)}/contributions`, {
      headers: { 'User-Agent': 'saeed.cool build', Accept: 'text/html' },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const days = parse(await res.text());
    if (days.length < 300) throw new Error(`only ${days.length} days parsed`);
    return { days, total: days.reduce((n, d) => n + d.count, 0) };
  } catch (err) {
    console.warn(`[contributions] skipped: ${(err as Error).message}`);
    return null;
  }
}

export function parse(html: string): Day[] {
  const counts = new Map<string, number>();
  for (const m of html.matchAll(/<tool-tip\b[^>]*\bfor="([^"]+)"[^>]*>([^<]*)<\/tool-tip>/g)) {
    const n = /^\s*(\d[\d,]*)\s+contribution/.exec(m[2]);
    counts.set(m[1], n ? Number(n[1].replace(/,/g, '')) : 0);
  }
  const days: Day[] = [];
  for (const m of html.matchAll(/<td\b[^>]*\bdata-date="[^"]+"[^>]*>/g)) {
    const tag = m[0];
    const date = /\bdata-date="(\d{4}-\d{2}-\d{2})"/.exec(tag)?.[1];
    const level = Number(/\bdata-level="(\d)"/.exec(tag)?.[1] ?? 0);
    const id = /\bid="([^"]+)"/.exec(tag)?.[1] ?? '';
    if (!date) continue;
    days.push({
      date,
      level: Math.max(0, Math.min(4, level)) as Day['level'],
      count: counts.get(id) ?? (level > 0 ? 1 : 0),
    });
  }
  return days.sort((a, b) => a.date.localeCompare(b.date));
}
