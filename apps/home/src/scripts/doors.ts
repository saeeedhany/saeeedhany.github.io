const art = [...document.querySelectorAll<HTMLImageElement>('.art img')];
const credit = document.getElementById('credit')!;
const body = document.body;
const home = document.querySelector<HTMLElement>('.home')!;
let opener: HTMLElement | null = null;

function showArt(k: string | null): void {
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
  showArt(null);
  const el = document.getElementById(panel)!;
  el.hidden = false;
  home.inert = true;
  requestAnimationFrame(() => body.classList.add(`p-${panel}`));
  setTimeout(() => {
    if (!body.classList.contains(`p-${panel}`)) return;
    const q = document.getElementById('q') as HTMLTextAreaElement | null;
    (panel === 'ask' && q && !q.disabled ? q : el.querySelector<HTMLElement>('[data-close]'))?.focus();
  }, 500);
}

function close(): void {
  const panel = ['about', 'ask'].find((p) => body.classList.contains(`p-${p}`));
  if (!panel) return;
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
  d.addEventListener('mouseleave', () => showArt(null));
  d.addEventListener('focus', () => showArt(k));
  d.addEventListener('blur', () => showArt(null));
  if (d.dataset.panel) {
    d.addEventListener('click', (e) => {
      e.preventDefault();
      open(d.dataset.panel!, d);
    });
  }
}

for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', close);
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') close();
});
