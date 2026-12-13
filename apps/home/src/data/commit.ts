export interface LastCommit {
  repo: string;
  sha: string;
  message: string;
  date: string;
}

interface PushEvent {
  type?: string;
  repo?: { name?: string };
  payload?: { head?: string };
  created_at?: string;
}

export function latestPush(events: unknown[]): { repo: string; head: string; at: string } | null {
  let best: { repo: string; head: string; at: string } | null = null;
  for (const e of events as PushEvent[]) {
    if (e?.type !== 'PushEvent' || !e.repo?.name || !e.payload?.head || !e.created_at) continue;
    if (!best || e.created_at > best.at) best = { repo: e.repo.name, head: e.payload.head, at: e.created_at };
  }
  return best;
}

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'} ago`;

export function relativeTime(iso: string, now: Date): string {
  const sec = (now.getTime() - new Date(iso).getTime()) / 1000;
  if (sec < 60) return 'just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return plural(min, 'minute');
  const hours = Math.floor(min / 60);
  if (hours < 24) return plural(hours, 'hour');
  const days = Math.round(hours / 24);
  if (days <= 1) return 'yesterday';
  if (days < 14) return plural(days, 'day');
  if (days < 60) return plural(Math.round(days / 7), 'week');
  return plural(Math.round(days / 30), 'month');
}

const headers = (): Record<string, string> => {
  const h: Record<string, string> = { 'User-Agent': 'saeed.cool build', Accept: 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) h.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return h;
};

let pending: Promise<LastCommit | null> | null = null;

export function getLastCommit(user: string): Promise<LastCommit | null> {
  pending ??= load(user);
  return pending;
}

async function load(user: string): Promise<LastCommit | null> {
  if (process.env.SAEED_OFFLINE) return null;
  try {
    const ev = await fetch(`https://api.github.com/users/${encodeURIComponent(user)}/events/public?per_page=50`, {
      headers: headers(),
      signal: AbortSignal.timeout(15_000),
    });
    if (!ev.ok) throw new Error(`events HTTP ${ev.status}`);
    const push = latestPush(await ev.json());
    if (!push) throw new Error('no push events');
    const res = await fetch(`https://api.github.com/repos/${push.repo}/commits/${push.head}`, {
      headers: headers(),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`commit HTTP ${res.status}`);
    const c = await res.json();
    return {
      repo: push.repo.split('/')[1],
      sha: push.head.slice(0, 7),
      message: String(c?.commit?.message ?? '').split('\n')[0],
      date: c?.commit?.author?.date ?? push.at,
    };
  } catch (err) {
    console.warn(`[commit] skipped: ${(err as Error).message}`);
    return null;
  }
}
