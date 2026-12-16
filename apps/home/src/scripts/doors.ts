import { afterLoad } from '@saeed/ui/visit';
const art = [...document.querySelectorAll<HTMLImageElement>('.art img')];
const credit = document.getElementById('credit')!;
const body = document.body;
const home = document.querySelector<HTMLElement>('.home')!;
const PANELS = ['about', 'ask', 'work'];
let opener: HTMLElement | null = null;
let warm = false;
let rest: string | null = null;

function warmArt(): void {
  if (warm) return;
  warm = true;
  for (const a of art) if (a.dataset.src) a.src = a.dataset.src;
}

afterLoad(() => ('requestIdleCallback' in window ? requestIdleCallback(warmArt, { timeout: 3000 }) : setTimeout(warmArt, 1200)));

function showArt(k: string | null): void {
  warmArt();
  let text = '';
  for (const a of art) {
    const on = a.dataset.k === k;
    a.classList.toggle('on', on);
    if (on) text = a.dataset.credit ?? '';
  }
  credit.textContent = text;
  credit.classList.toggle('on', !!k);
  body.classList.toggle('showing', !!k);
}

function open(panel: string, from: HTMLElement): void {
  opener = from;
  rest = panel === 'about' ? 'me' : null;
  showArt(rest);
  const el = document.getElementById(panel)!;
  el.hidden = false;
  home.inert = true;
  requestAnimationFrame(() => body.classList.add(`p-${panel}`));
  setTimeout(() => {
    if (!body.classList.contains(`p-${panel}`)) return;
    const q = document.getElementById('q') as HTMLTextAreaElement | null;
    (panel === 'ask' && q && !q.disabled ? q : el.querySelector<HTMLElement>('[data-close]'))?.focus({ preventScroll: true });
  }, 500);
}

function close(): void {
  const panel = PANELS.find((p) => body.classList.contains(`p-${p}`));
  if (!panel) return;
  if (location.hash === `#${panel}`) history.replaceState(null, '', location.pathname + location.search);
  rest = null;
  showArt(null);
  body.classList.remove(`p-${panel}`);
  home.inert = false;
  setTimeout(() => {
    if (!body.classList.contains(`p-${panel}`)) document.getElementById(panel)!.hidden = true;
  }, 500);
  opener?.focus();
}

for (const d of document.querySelectorAll<HTMLAnchorElement>('.door')) {
  const k = d.dataset.k!;
  d.addEventListener('mouseenter', () => showArt(k));
  d.addEventListener('mouseleave', () => showArt(rest));
  d.addEventListener('focus', () => showArt(k));
  d.addEventListener('blur', () => showArt(rest));
  if (d.dataset.panel) {
    d.addEventListener('click', (e) => {
      e.preventDefault();
      open(d.dataset.panel!, d);
    });
  }
}

for (const a of document.querySelectorAll<HTMLAnchorElement>('.wk a[data-art]')) {
  const k = a.dataset.art!;
  a.addEventListener('mouseenter', () => showArt(k));
  a.addEventListener('mouseleave', () => showArt(rest));
  a.addEventListener('focus', () => showArt(k));
  a.addEventListener('blur', () => showArt(rest));
}

for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', close);
const doors = [...document.querySelectorAll<HTMLAnchorElement>('.door')];
const panelOpen = () => PANELS.some((p) => body.classList.contains(`p-${p}`));

addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  if (e.key === 'Escape') close();
  if (!/^[1-9]$/.test(e.key) || e.metaKey || e.ctrlKey || e.altKey || e.repeat || panelOpen()) return;
  if ((e.target as Element).closest?.('input, textarea, select, [contenteditable]')) return;
  const door = doors[Number(e.key) - 1];
  if (!door) return;
  e.preventDefault();
  door.click();
});

document.addEventListener('click', (e) => {
  const a = (e.target as Element).closest?.<HTMLAnchorElement>('a[href^="#"]:not(.door)');
  const k = a?.getAttribute('href')!.slice(1);
  if (!a || !k || !PANELS.includes(k) || body.classList.contains(`p-${k}`)) return;
  e.preventDefault();
  close();
  open(k, a);
});

function fromHash(): void {
  const k = location.hash.slice(1);
  if (!PANELS.includes(k) || body.classList.contains(`p-${k}`)) return;
  const door = doors.find((d) => d.dataset.panel === k);
  if (!door) return;
  close();
  open(k, door);
}

addEventListener('hashchange', fromHash);
fromHash();
