export type ThemeId = 'gold' | 'lapis' | 'malachite' | 'vermilion' | 'rose';

export const THEMES: readonly { id: ThemeId; accent: string }[] = [
  { id: 'gold', accent: '#e8d9a8' },
  { id: 'lapis', accent: '#93acf5' },
  { id: 'malachite', accent: '#8ccfa4' },
  { id: 'vermilion', accent: '#ee8f72' },
  { id: 'rose', accent: '#e3a0c0' },
];

const IDS = THEMES.map((t) => t.id);

const isTheme = (v: string): v is ThemeId => (IDS as string[]).includes(v);

export function skyTheme(hour: number): ThemeId {
  return hour >= 19 || hour < 6 ? 'lapis' : 'gold';
}

export function parseThemeCookie(cookie: string, fallback: ThemeId = 'gold'): ThemeId {
  for (const part of cookie.split(';')) {
    const [k, v] = part.trim().split('=');
    if (k === 'theme' && v && isTheme(v)) return v;
  }
  return fallback;
}

export function themeCookie(id: ThemeId, domain: string | null): string {
  const base = `theme=${id}; Path=/; Max-Age=31536000; SameSite=Lax`;
  return domain ? `${base}; Domain=${domain}` : base;
}

export function nextTheme(id: ThemeId): ThemeId {
  return IDS[(IDS.indexOf(id) + 1) % IDS.length];
}

export function applyTheme(id: ThemeId): void {
  const root = document.documentElement;
  if (id === 'gold') root.removeAttribute('data-theme');
  else root.dataset.theme = id;
  const domain = location.hostname.endsWith('saeed.cool') ? '.saeed.cool' : null;
  try {
    document.cookie = themeCookie(id, domain);
  } catch {}
}
