export type Status = Record<string, 'up' | 'down'>;
export type Since = { at: Date; back: boolean };

const DAY = 86400000;

export function readStatus(v: unknown): Status {
  const sites = (v as { sites?: unknown } | null)?.sites;
  if (!sites || typeof sites !== 'object') return {};
  const out: Status = {};
  for (const [k, s] of Object.entries(sites)) if (s === 'up' || s === 'down') out[k] = s;
  return out;
}

export function readSince(v: unknown): Record<string, Since> {
  const since = (v as { since?: unknown } | null)?.since;
  if (!since || typeof since !== 'object') return {};
  const out: Record<string, Since> = {};
  for (const [k, s] of Object.entries(since)) {
    const at = new Date(typeof (s as { at?: unknown })?.at === 'string' ? (s as { at: string }).at : NaN);
    if (!Number.isNaN(at.getTime())) out[k] = { at, back: (s as { back?: unknown }).back === true };
  }
  return out;
}

export function sinceLine(state: 'up' | 'down', since: Since | undefined, now: Date, zone?: string): string {
  if (!since) return state === 'down' ? 'not answering right now' : '';
  const days = Math.floor((now.getTime() - since.at.getTime()) / DAY);
  const span = `${days} day${days === 1 ? '' : 's'}`;
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(since.at);
  if (state === 'down') return days >= 1 ? `not answering for ${span}` : `not answering since ${time}`;
  if (days >= 1) return `up for ${span}`;
  return since.back ? `back since ${time}` : '';
}

export function paintStatus(links: HTMLAnchorElement[], status: Status, since: Record<string, Since> = {}, now = new Date()): void {
  for (const a of links) {
    const n = a.dataset.n ?? '';
    const s = status[n];
    if (!s) continue;
    a.dataset.st = s;
    const line = sinceLine(s, since[n], now);
    if (line) a.dataset.d = `${a.dataset.d ?? ''}, ${line}`;
  }
}
